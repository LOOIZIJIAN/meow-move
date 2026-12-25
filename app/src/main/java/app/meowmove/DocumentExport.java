package app.meowmove;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.system.ErrnoException;
import android.system.Os;
import android.system.OsConstants;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.provider.OpenableColumns;

import java.io.ByteArrayOutputStream;
import java.io.SyncFailedException;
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

    static Target target(ContentResolver resolver, Uri uri) {
        return new Target() {
            public OutputStream open(String mode) throws IOException {
                ParcelFileDescriptor descriptor = resolver.openFileDescriptor(uri, mode);
                if (descriptor == null) throw new IOException("No output descriptor");
                return new ParcelFileDescriptor.AutoCloseOutputStream(descriptor);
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
        };
    }

    void save(ContentResolver resolver, Uri uri) throws IOException {
        write(target(resolver, uri));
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
                    // A cloud provider may expose a pipe rather than a regular file.
                    if (out instanceof FileOutputStream) {
                        java.io.FileDescriptor fd = ((FileOutputStream) out).getFD();
                        try {
                            if (OsConstants.S_ISREG(Os.fstat(fd).st_mode)) fd.sync();
                        } catch (ErrnoException | SyncFailedException ignored) {
                            // Always verify via the closed document's reader below.
                        }
                    }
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

    static final class Inspection {
        final long bytes, listed;
        final String preview;

        Inspection(long bytes, long listed, String preview) {
            this.bytes = bytes;
            this.listed = listed;
            this.preview = preview;
        }

        String summary() {
            if (bytes < 0) return "文件应用报告 " + listed + " 字节，但未允许读回内容。";
            String text = "实际读回 " + bytes + " 字节";
            if (listed >= 0 && listed != bytes) text += "\n文件列表报告 " + listed + " 字节，和实际内容不一致。";
            if (bytes == 0) text += "\n这份文件没有内容，请在 Setlog 中重新导出。";
            return text;
        }
    }

    // Read a user-picked file without importing it, or check a freshly closed
    // destination against the immutable snapshot. Never accept a size in place
    // of a readable but empty or incomplete stream.
    static Inspection inspect(Target target, DocumentExport reference) throws IOException {
        InputStream stream;
        try {
            stream = target.read();
        } catch (IOException | RuntimeException unavailable) {
            stream = null;
        }
        if (stream == null) {
            long listed = target.size();
            if (reference != null && listed == reference.bytes) return new Inspection(-1, listed, "");
            throw new IOException("Cannot read document");
        }
        byte[] buffer = new byte[16384], expected = new byte[buffer.length];
        ByteArrayOutputStream head = new ByteArrayOutputStream();
        long count = 0;
        try (InputStream input = stream;
             DataInputStream original = reference == null ? null :
                     new DataInputStream(new FileInputStream(reference.source))) {
            int n;
            while ((n = input.read(buffer)) != -1) {
                count += n;
                if (count > 20L * 1024 * 1024) throw new IOException("Document too large");
                if (original != null) {
                    if (count > reference.bytes) throw new IOException("Long document");
                    original.readFully(expected, 0, n);
                    for (int i = 0; i < n; i++) {
                        if (buffer[i] != expected[i]) throw new IOException("Mismatched document");
                    }
                }
                if (head.size() < 1024) head.write(buffer, 0, Math.min(n, 1024 - head.size()));
            }
            if (reference != null && count != reference.bytes) throw new IOException("Short document");
        }
        String text = head.toString(java.nio.charset.StandardCharsets.UTF_8.name()).trim();
        if (text.length() > 240) text = text.substring(0, 240) + "…";
        return new Inspection(count, target.size(), text);
    }

    // Some providers publish asynchronously. Check visibility again after
    // closing the writer and, for Downloads, *after* clearing IS_PENDING.
    Inspection confirm(Target target) throws IOException {
        Inspection result = null;
        for (int delay : new int[]{200, 400, 800}) {
            SystemClock.sleep(delay);
            try {
                result = inspect(target, this);
                if (result.bytes == bytes && (result.listed < 0 || result.listed == bytes)) return result;
            } catch (IOException e) {
                result = null;
                if (delay == 800) throw e;
            }
        }
        if (result == null) throw new IOException("Unable to confirm export");
        return result;
    }

    private boolean matches(Target target) {
        try {
            inspect(target, this);
            return true;
        } catch (IOException e) {
            return false;
        }
    }

    static final String DOWNLOAD_FOLDER = "Setlog";

    Uri download(ContentResolver resolver) throws IOException {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) throw new IOException("Downloads unavailable");
        checkSource();
        ContentValues values = new ContentValues();
        values.put(MediaStore.Downloads.DISPLAY_NAME, name);
        values.put(MediaStore.Downloads.MIME_TYPE, mime);
        values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/" + DOWNLOAD_FOLDER + "/");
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
