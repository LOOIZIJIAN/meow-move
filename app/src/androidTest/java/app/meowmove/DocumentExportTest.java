package app.meowmove;

import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.test.InstrumentationTestCase;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

@SuppressWarnings("deprecation")
public class DocumentExportTest extends InstrumentationTestCase {
    private static final String TEXT = "# Setlog · 训练日志\n\n杠铃卧推 60 kg × 8\n";
    private static final byte[] DATA = TEXT.getBytes(StandardCharsets.UTF_8);
    private Context context;
    private DocumentExport export;

    @Override protected void setUp() throws Exception {
        super.setUp();
        context = getInstrumentation().getTargetContext();
        export = DocumentExport.prepare(context,"test.md","text/markdown",DATA);
    }

    @Override protected void tearDown() throws Exception {
        export.discard();
        super.tearDown();
    }

    static class Sink implements DocumentExport.Target {
        byte[] saved = new byte[0];
        int opens;
        boolean skip, corrupt, shortWrite, rejectMode, failClose, readDenied;
        @Override public OutputStream open(String mode) throws IOException {
            opens++;
            if (rejectMode && "wt".equals(mode)) throw new IOException("Unsupported mode");
            return new ByteArrayOutputStream(){
                @Override public void close() throws IOException {
                    if (failClose) throw new IOException("Commit failed");
                    if (!skip) saved = toByteArray();
                    if (corrupt) saved[0] ^= 1;
                    if (shortWrite) saved = Arrays.copyOf(saved,saved.length-1);
                }
            };
        }
        @Override public InputStream read() {
            if (readDenied) throw new SecurityException();
            return new ByteArrayInputStream(saved);
        }
        @Override public long size(){return saved.length;}
    }

    public void testRestoreAndRepeatedNames() throws Exception {
        Bundle state = export.state();
        DocumentExport restored = DocumentExport.restore(context,state);
        DocumentExport second = DocumentExport.prepare(context,export.name,export.mime,new byte[]{1});
        try {
            assertNotNull(restored);
            assertFalse(second.state().getString("file").equals(state.getString("file")));
            Sink sink = new Sink();
            restored.write(sink);
            assertTrue(Arrays.equals(DATA,sink.saved));
            assertEquals(DATA.length,restored.bytes);
            assertEquals(1,sink.opens);
        } finally { second.discard(); }
    }

    public void testMissingSourceCannotTruncateDestination() throws Exception {
        export.discard();
        Sink sink = new Sink();
        sink.saved = DATA;
        try { export.write(sink);fail(); } catch(IOException expected) {}
        assertEquals(0,sink.opens);
        try { DocumentExport.prepare(context,"test.md","text/markdown",new byte[0]);fail(); }
        catch(IOException expected) {}
    }

    public void testUnsupportedModeAndWriteOnlyProvider() throws Exception {
        Sink sink = new Sink();
        sink.rejectMode = true;
        sink.readDenied = true;
        export.write(sink);
        assertEquals(2,sink.opens);
        assertTrue(Arrays.equals(DATA,sink.saved));
    }

    public void testProviderThatSilentlyDropsFirstWriteCanRecover() throws Exception {
        Sink sink = new Sink() {
            @Override public OutputStream open(String mode) throws IOException {
                skip = "wt".equals(mode);
                return super.open(mode);
            }
        };
        export.write(sink);
        assertEquals(2,sink.opens);
        assertTrue(Arrays.equals(DATA,sink.saved));
    }

    public void testEmptyPartialCorruptAndFailedCloseAreNeverSuccessful() throws Exception {
        for (int i=0;i<5;i++) {
            Sink sink = new Sink();
            sink.skip = i==0 || i==4;
            sink.shortWrite = i==1;
            sink.corrupt = i==2;
            sink.failClose = i==3;
            sink.readDenied = i==4;
            try { export.write(sink);fail("Unverified save "+i); } catch(IOException expected) {}
        }
    }

    public void testInspectionSeparatesStaleListingFromEmptyFile() throws Exception {
        Sink target = new Sink() {
            @Override public long size() { return 0; }
        };
        DocumentExport.Inspection empty = DocumentExport.inspect(target, null);
        assertEquals(0L, empty.bytes);
        assertTrue(empty.summary().contains("没有内容"));
        target.saved = DATA;
        DocumentExport.Inspection complete = export.confirm(target);
        assertEquals(0L, complete.listed);
        assertEquals(DATA.length, complete.bytes);
        assertTrue(complete.summary().contains("不一致"));
        assertEquals(TEXT.trim(), complete.preview);
        assertEquals(0, target.opens);
    }

    public void testEmptyPublishedFileCannotUseStaleLength() throws Exception {
        Sink target = new Sink() {
            @Override public long size() { return DATA.length; }
        };
        export.write(target);
        target.saved = new byte[0];
        try { export.confirm(target); fail("Published empty file reported as saved"); }
        catch (IOException expected) {}
        assertEquals(1, target.opens);
    }

    public void testWriteOnlyCannotBeReportedAsReadBack() throws Exception {
        Sink sink = new Sink();
        sink.readDenied = true;
        export.write(sink);
        DocumentExport.Inspection check = export.confirm(sink);
        assertEquals(-1L, check.bytes);
        assertEquals(DATA.length, check.listed);
        assertEquals("", check.preview);
        try { DocumentExport.inspect(sink, null); fail("No permission to read"); }
        catch (IOException expected) {}
    }

    public void testClipDataAndRegularPickerResult() {
        Uri uri = Uri.parse("content://example/document/a");
        assertNull(DocumentExport.destination(new Intent()));
        assertEquals(uri,DocumentExport.destination(new Intent().setData(uri)));
        Intent intent = new Intent();
        intent.setClipData(ClipData.newRawUri("test.md",uri));
        assertEquals(uri,DocumentExport.destination(intent));
    }

    public void testLocalDownloadsRoundTrip() throws Exception {
        if(Build.VERSION.SDK_INT<29)return;
        Uri uri = export.download(context.getContentResolver());
        try {
            assertEquals(TEXT, Store.read(context.getContentResolver().openInputStream(uri),1024));
            DocumentExport.Inspection proof = export.confirm(
                    DocumentExport.target(context.getContentResolver(), uri));
            assertEquals(DATA.length, proof.bytes);
            assertEquals(DATA.length, proof.listed);
            assertEquals(TEXT.trim(), proof.preview);
        } finally {
            context.getContentResolver().delete(uri,null,null);
        }
    }
}
