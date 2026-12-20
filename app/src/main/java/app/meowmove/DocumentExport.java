package app.meowmove;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.provider.OpenableColumns;

import java.io.DataInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** A snapshot belongs to one save operation, even while DocumentsUI owns the screen. */
final class DocumentExport {
    static final ExecutorService IO = Executors.newSingleThreadExecutor();
    final String name;
    final String mime;
    final long bytes;
    private final File source;

    private DocumentExport(File source, String name, String mime, long bytes) {
        this.source = source;
        this.name = name;
        this.mime = mime;
        this.bytes = bytes;
    }

    private static File directory(Context context) {
        return new File(context.getNoBackupFilesDir(), "pending-exports");
    }

    static DocumentExport prepare(Context context, String name, String mime, byte[] data) throws IOException {
        if (data.length == 0) throw new IOException("Empty document");
        File dir = directory(context);
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("No staging directory");
        // Clean up snapshots abandoned when the picker or process was terminated.
        File[] stale = dir.listFiles();
        long cutoff = System.currentTimeMillis() - 24L * 60 * 60 * 1000;
        if (stale != null) for (File f : stale) {
            if (f.lastModified() < cutoff) f.delete();
        }
        File file = File.createTempFile("export-", ".tmp", dir);
        DocumentExport pending = new DocumentExport(file, name, mime, data.length);
        try {
            try (FileOutputStream out = new FileOutputStream(file)) {
                out.write(data);
                out.getFD().sync();
            }
            pending.checkSource();
            return pending;
        } catch (IOException e) {
            pending.discard();
            throw e;
        }
    }

    Bundle state() {
        Bundle b = new Bundle();
        b.putString("file", source.getName());
        b.putString("name", name);
        b.putString("mime", mime);
        b.putLong("bytes", bytes);
        return b;
    }

    static DocumentExport restore(Context context, Bundle state) {
        if (state == null) return null;
        String token = state.getString("file", "");
        if (!token.matches("export-[A-Za-z0-9_-]+[.]tmp")) return null;
        return new DocumentExport(new File(directory(context), token), state.getString("name"),
                state.getString("mime"), state.getLong("bytes"));
    }

    static Uri destination(Intent intent) {
        if (intent == null) return null;
        if (intent.getData() != null) return intent.getData();
        if (intent.getClipData() != null && intent.getClipData().getItemCount() == 1)
            return intent.getClipData().getItemAt(0).getUri();
        return null;
    }

    void discard() {
        source.delete();
    }

    boolean ready() {
        return bytes > 0 && source.length() == bytes;
    }

    private void checkSource() throws IOException {
        if (!ready()) throw new IOException("Incomplete export snapshot");
    }

    interface Target {
        OutputStream open(String mode) throws IOException;
        InputStream read() throws IOException;
        long size();
    }

    void save(ContentResolver resolver, Uri uri) throws IOException {
        write(new Target() {
            public OutputStream open(String mode) throws IOException {
                return resolver.openOutputStream(uri, mode);
            }
            public InputStream read() throws IOException {
                return resolver.openInputStream(uri);
            }
            public long size() {
                try (Cursor c = resolver.query(uri, new String[]{OpenableColumns.SIZE}, null, null, null)) {
                    if (c != null && c.moveToFirst() && !c.isNull(0)) return c.getLong(0);
                } catch (RuntimeException ignored) {}
                return -1;
            }
        });
    }

    void write(Target target) throws IOException {
        // Some document providers only accept the standard "w" mode.
        for (String mode : new String[]{"wt", "w"}) {
            checkSource(); // Never truncate a destination before validating the source.
            try {
                try (InputStream in = new FileInputStream(source);
                     OutputStream out = target.open(mode)) {
                    if (out == null) throw new IOException("No output stream");
                    byte[] buffer = new byte[16384];
                    long copied = 0;
                    int n;
                    while ((n = in.read(buffer)) != -1) {
                        out.write(buffer, 0, n);
                        copied += n;
                    }
                    if (copied != bytes) throw new IOException("Short copy");
                    out.flush();
                }
                // Close is the commit point for many providers. Allow for delayed visibility.
                if (matches(target)) return;
                SystemClock.sleep(250);
                if (matches(target)) return;
            } catch (IOException | RuntimeException e) {
                if ("w".equals(mode)) throw new IOException("Could not save document", e);
            }
        }
        throw new IOException("Saved document failed verification");
    }

    private boolean matches(Target target) throws IOException {
        InputStream saved;
        try {
            saved = target.read();
        } catch (IOException | RuntimeException unavailable) {
            saved = null;
        }
        // A provider may grant write-only access. In that case require an explicit length.
        if (saved == null) return target.size() == bytes;
        try (DataInputStream actual = new DataInputStream(saved);
             InputStream expected = new FileInputStream(source)) {
            byte[] a = new byte[16384], b = new byte[a.length];
            long checked = 0;
            int n;
            while ((n = expected.read(a)) != -1) {
                try {
                    actual.readFully(b, 0, n);
                } catch (java.io.EOFException shortFile) {
                    return false;
                }
                for (int i = 0; i < n; i++) if (a[i] != b[i]) return false;
                checked += n;
            }
            return checked == bytes && actual.read() == -1;
        }
    }

    Uri download(ContentResolver resolver) throws IOException {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) throw new IOException("Downloads unavailable");
        checkSource();
        ContentValues values = new ContentValues();
        values.put(MediaStore.Downloads.DISPLAY_NAME, name);
        values.put(MediaStore.Downloads.MIME_TYPE, mime);
        values.put(MediaStore.Downloads.IS_PENDING, 1);
        Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        if (uri == null) throw new IOException("Could not create download");
        boolean published = false;
        try {
            save(resolver, uri);
            values.clear();
            values.put(MediaStore.Downloads.IS_PENDING, 0);
            if (resolver.update(uri, values, null, null) != 1) throw new IOException("Could not publish download");
            published = true;
            return uri;
        } finally {
            // Only remove an unpublished item created here, never a user-selected document.
            if (!published) resolver.delete(uri, null, null);
        }
    }
}
