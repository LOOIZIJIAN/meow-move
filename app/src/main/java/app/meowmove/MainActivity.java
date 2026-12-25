package app.meowmove;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.provider.OpenableColumns;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import org.json.*;

public class MainActivity extends Activity {
    private WebView web;
    private FrameLayout viewport;
    private boolean darkAppearance;
    private AlertDialog.Builder dialogBuilder() {
        return new AlertDialog.Builder(this, darkAppearance
                ? android.R.style.Theme_Material_Dialog_Alert : android.R.style.Theme_Material_Light_Dialog_Alert);
    }
    private void applyAppearance(boolean dark) {
        darkAppearance = dark;
        int color = dark ? Color.rgb(9,9,11) : Color.WHITE;
        Window window = getWindow();
        window.setStatusBarColor(color);
        window.setNavigationBarColor(color);
        web.setBackgroundColor(color);
        viewport.setBackgroundColor(color);
        if (Build.VERSION.SDK_INT >= 30) {
            int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                    | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            window.getInsetsController().setSystemBarsAppearance(dark ? 0 : mask, mask);
        } else {
            View decor = window.getDecorView();
            int mask = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            int flags = decor.getSystemUiVisibility();
            decor.setSystemUiVisibility(dark ? flags & ~mask : flags | mask);
        }
    }
    private boolean restRegistered;
    private final BroadcastReceiver restChanges=new BroadcastReceiver(){public void onReceive(Context c,Intent intent){try{event(new JSONObject().put("type","restChanged"));}catch(Exception ignored){}}};
    static volatile boolean foreground;
    static boolean isVisible(Context context){return foreground&&((PowerManager)context.getSystemService(POWER_SERVICE)).isInteractive()&&!((KeyguardManager)context.getSystemService(KEYGUARD_SERVICE)).isKeyguardLocked();}
    private static final String ORIGIN="https://appassets.androidplatform.net/";
    private static final int BACKUP=21,EXPORT=22,IMPORT=23,PLAN=24,CHECK_EXPORT=25;
    // API 28-32 uses a signature permission; the not-exported receiver flag starts at API 33.
    @android.annotation.SuppressLint("UnspecifiedRegisterReceiverFlag")
    @Override public void onCreate(Bundle state){super.onCreate(state);
        if (state != null) pendingExport = DocumentExport.restore(this, state.getBundle("pending-export"));
        web=new WebView(this);
        // WebView does not reliably inset its HTML viewport when padded directly.
        // Inset the parent instead so fixed controls and the keyboard share the safe viewport.
        viewport=new FrameLayout(this);applyAppearance(true);
        viewport.addView(web,new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,ViewGroup.LayoutParams.MATCH_PARENT));setContentView(viewport);
        if(Build.VERSION.SDK_INT>=30){getWindow().setDecorFitsSystemWindows(false);
            viewport.setOnApplyWindowInsetsListener((v,insets)->{android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());android.graphics.Insets ime=insets.getInsets(WindowInsets.Type.ime());v.setPadding(bars.left,bars.top,bars.right,Math.max(bars.bottom,ime.bottom));return WindowInsets.CONSUMED;});viewport.requestApplyInsets();}
        WebSettings settings=web.getSettings();settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(false);settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);settings.setTextZoom(100);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        web.addJavascriptInterface(new Bridge(),"Android");
        web.setWebViewClient(new WebViewClient(){
            @Override public void onPageFinished(WebView v,String url){if(getIntent().getBooleanExtra("openTimer",false))v.evaluateJavascript("window.openRestTimer&&window.openRestTimer()",null);}
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                String url=r.getUrl().toString();if(!url.startsWith(ORIGIN+"assets/"))return blocked();
                String path=url.substring((ORIGIN+"assets/").length()).split("\\?")[0];if(path.contains("..")||path.contains("%"))return blocked();
                try{String mime=path.endsWith(".css")?"text/css":path.endsWith(".js")?"application/javascript":path.endsWith(".json")?"application/json":path.endsWith(".webp")?"image/webp":path.endsWith(".svg")?"image/svg+xml":path.endsWith(".woff2")?"font/woff2":"text/html";return new WebResourceResponse(mime,"UTF-8",getAssets().open(path));}catch(Exception e){return blocked();}
            }
            private WebResourceResponse blocked(){return new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));}
        });
        IntentFilter restFilter=new IntentFilter(RestReceiver.CHANGED);if(Build.VERSION.SDK_INT>=33)registerReceiver(restChanges,restFilter,Context.RECEIVER_NOT_EXPORTED);else registerReceiver(restChanges,restFilter,"app.meowmove.INTERNAL",null);restRegistered=true;
        web.setWebChromeClient(new WebChromeClient());web.loadUrl(ORIGIN+"assets/index.html");
        if(Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,()->handleBack());
    }
    @Override protected void onResume(){super.onResume();foreground=true;try{RestReceiver.sync(this,true);}catch(Exception ignored){}Backup.kick(this);readPlanFile(false);if(web!=null)web.postDelayed(()->web.evaluateJavascript("window.nativeResume&&window.nativeResume()",null),250);}
    @Override protected void onDestroy(){if(restRegistered)unregisterReceiver(restChanges);super.onDestroy();}
    @Override protected void onPause(){foreground=false;getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);super.onPause();}
    @Override protected void onNewIntent(Intent intent){super.onNewIntent(intent);setIntent(intent);if(intent.getBooleanExtra("openTimer",false))web.evaluateJavascript("window.openRestTimer&&window.openRestTimer()",null);}
    private void handleBack(){web.evaluateJavascript("window.appBack&&window.appBack()",result->{if("false".equals(result))finish();});}
    @Override public boolean onKeyUp(int keyCode,KeyEvent event){if(Build.VERSION.SDK_INT<33&&keyCode==KeyEvent.KEYCODE_BACK){handleBack();return true;}return super.onKeyUp(keyCode,event);}
    private void event(JSONObject data){runOnUiThread(()->{if(!isFinishing())web.evaluateJavascript("window.nativeEvent&&window.nativeEvent("+data+")",null);});}
    private void notice(String message){try{event(new JSONObject().put("type","notice").put("message",message));}catch(Exception ignored){}}
    private String error(Exception e){try{return new JSONObject().put("ok",false).put("error",e.getMessage()==null?"操作失败":e.getMessage()).toString();}catch(Exception ignored){return "{\"ok\":false}";}}
    private void picker(String action,String mime,int request,String name){Intent i=new Intent(action);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType(mime);i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);if(name!=null)i.putExtra(Intent.EXTRA_TITLE,name);if(request==IMPORT)i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);try{startActivityForResult(i,request);}catch(Exception e){notice("手机没有可用的文件选择器");}}
    private DocumentExport pendingExport;

    @Override protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (pendingExport != null) out.putBundle("pending-export", pendingExport.state());
    }

    private void exportNotice(String message) {
        // The result may arrive before the WebView has loaded after process recreation.
        runOnUiThread(() -> Toast.makeText(getApplicationContext(), message, Toast.LENGTH_LONG).show());
    }

    private void chooseExportDestination(DocumentExport file) {
        if (pendingExport != null || isFinishing() || isDestroyed()) {
            file.discard();
            exportNotice("请先完成上一次保存，再重新导出");
            return;
        }
        pendingExport = file;
        Intent create = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE).setType(file.mime)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                .putExtra(Intent.EXTRA_TITLE, file.name);
        try {
            startActivityForResult(create, EXPORT);
        } catch (RuntimeException e) {
            pendingExport = null;
            exportFailed(file);
        }
    }

    private void exportFailed(DocumentExport file) {
        if (!file.ready()) {
            file.discard();
            exportNotice("临时文件已失效，原记录仍保留，请重新导出");
            return;
        }
        if (isFinishing() || isDestroyed()) {
            file.discard();
            exportNotice("未能确认导出文件内容，请重新导出");
            return;
        }
        AlertDialog.Builder dialog = dialogBuilder()
                .setTitle("无法确认文件已完整保存")
                .setMessage("请检查保存位置和可用空间。空文件无法使用，原训练记录仍在Setlog中。")
                .setNegativeButton("取消", (d, w) -> file.discard())
                .setOnCancelListener(d -> file.discard())
                .setPositiveButton("重选位置", (d, w) -> chooseExportDestination(file));
        if (Build.VERSION.SDK_INT >= 29) {
            dialog.setNeutralButton("另存到下载", (d, w) -> saveExport(file, null));
        }
        dialog.show();
    }

    private void showInspection(String label, DocumentExport.Inspection check, boolean saved) {
        String title = check.bytes < 0 ? "未能读回文件" : check.bytes == 0 ? "文件确实为空" :
                saved ? "已保存并核对内容" : "已读取文件";
        String message = label + "\n\n" + check.summary();
        if (isFinishing() || isDestroyed()) {
            exportNotice(title + " · " + check.summary());
            return;
        }
        AlertDialog.Builder dialog = dialogBuilder()
                .setTitle(title).setMessage(message).setPositiveButton("知道了", null);
        if (!check.preview.isEmpty()) {
            dialog.setNeutralButton("预览开头", (d, w) -> dialogBuilder()
                    .setTitle("文件内容预览").setMessage(check.preview)
                    .setPositiveButton("关闭", null).show());
        }
        dialog.show();
    }

    private void inspectExisting(Uri uri) {
        if (uri == null) return;
        DocumentExport.IO.execute(() -> {
            try {
                String label = name(uri);
                DocumentExport.Inspection check = DocumentExport.inspect(
                        DocumentExport.target(getContentResolver(), uri), null);
                runOnUiThread(() -> showInspection(label, check, false));
            } catch (IOException | RuntimeException e) {
                exportNotice("无法读取，请检查文件权限及大小（最多 20 MB）");
            }
        });
    }

    // A null destination here is only used for an explicit "save to Downloads" action.
    private void saveExport(DocumentExport file, Uri destination) {
        ContentResolver resolver = getContentResolver();
        DocumentExport.IO.execute(() -> {
            try {
                Uri result = destination;
                if (result != null) file.save(resolver, result);
                else result = file.download(resolver);
                String label = (destination == null ? "下载 / " + DocumentExport.DOWNLOAD_FOLDER + " / " : "")
                        + name(result, file.name);
                DocumentExport.Inspection check = file.confirm(DocumentExport.target(resolver, result));
                file.discard();
                runOnUiThread(() -> showInspection(label, check, true));
            } catch (IOException | RuntimeException failed) {
                runOnUiThread(() -> exportFailed(file));
            }
        });
    }

    private void finishExport(int result, Intent intent) {
        DocumentExport file = pendingExport;
        pendingExport = null;
        if (result != RESULT_OK) {
            if (file != null) file.discard();
            return;
        }
        if (file == null) {
            exportNotice("导出任务已中断，请重新导出");
            return;
        }
        Uri destination = DocumentExport.destination(intent);
        if (destination == null) exportFailed(file);
        else saveExport(file, destination);
    }

    private final class Bridge {
        @JavascriptInterface public void setAppearance(boolean dark) {
            runOnUiThread(() -> applyAppearance(dark));
        }
        @JavascriptInterface public String load(){try{return Store.get(MainActivity.this).load();}catch(Exception e){return error(e);}}
        @JavascriptInterface public String save(String value,boolean backupNow){try{
            JSONObject data=Store.get(MainActivity.this).saveFromWeb(value,backupNow);
            try{RestReceiver.sync(MainActivity.this,false);}catch(Exception ignored){}try{Backup.changed(MainActivity.this);if(backupNow)Backup.kick(MainActivity.this);}catch(Exception ignored){}
            return new JSONObject().put("ok",true).put("timer",data.optJSONObject("restTimer")).toString();
        }catch(Exception e){return error(e);}}
        @JavascriptInterface public String backupStatus(){return Backup.status(MainActivity.this);}
        @JavascriptInterface public void chooseBackup(){runOnUiThread(()->picker(Intent.ACTION_CREATE_DOCUMENT,"application/json",BACKUP,"setlog-backup.json"));}
        @JavascriptInterface public void backupNow(){Backup.changed(MainActivity.this);Backup.kick(MainActivity.this);notice("正在更新备份文件");}
        @JavascriptInterface public void disconnectBackup(){Backup.disconnect(MainActivity.this);notice("已停止自动备份，原备份文件仍保留");}
        @JavascriptInterface public void importFile(){runOnUiThread(()->picker(Intent.ACTION_OPEN_DOCUMENT,"*/*",IMPORT,null));}
        @JavascriptInterface public void checkExport() {
            runOnUiThread(() -> {
                Intent open = new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*")
                        .addCategory(Intent.CATEGORY_OPENABLE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try { startActivityForResult(open, CHECK_EXPORT); }
                catch (ActivityNotFoundException e) { exportNotice("手机没有可用的文件选择器"); }
            });
        }
        @JavascriptInterface public boolean supportsDownloads(){return Build.VERSION.SDK_INT >= 29;}
        @JavascriptInterface public void saveToDownloads(String name, String mime, String contents) {
            sendDocument(name, mime, contents, false, true);
        }
        @JavascriptInterface public void export(String name, String mime, String contents, boolean share) {
            sendDocument(name, mime, contents, share, false);
        }
        private void sendDocument(String name, String mime, String contents, boolean share, boolean downloads) {
            if (name == null || !name.matches("[A-Za-z0-9._-]+") || name.contains("..") ||
                    contents == null || contents.isEmpty()) {
                exportNotice("导出内容无效，请重新导出");
                return;
            }
            byte[] data = contents.getBytes(StandardCharsets.UTF_8);
            if (data.length > 20 * 1024 * 1024) {
                exportNotice("导出文件超过 20 MB，请缩短日期范围");
                return;
            }
            try {
                if (share) {
                    File dir = new File(getCacheDir(), "exports");
                    if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("No share directory");
                    File f = new File(dir, name);
                    try (FileOutputStream out = new FileOutputStream(f)) {
                        out.write(data);
                    }
                    runOnUiThread(() -> {
                        Uri uri = Uri.parse("content://app.meowmove.exports/" + name);
                        Intent i = new Intent(Intent.ACTION_SEND).setType(mime)
                                .putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        i.setClipData(ClipData.newRawUri(name, uri));
                        startActivity(Intent.createChooser(i, "导出训练记录"));
                    });
                } else {
                    DocumentExport file = DocumentExport.prepare(getApplicationContext(), name, mime, data);
                    if (downloads) saveExport(file, null);
                    else runOnUiThread(() -> chooseExportDestination(file));
                }
            } catch (IOException | RuntimeException e) {
                exportNotice("无法准备导出文件，请检查可用空间后重试");
            }
        }
        @JavascriptInterface public boolean restNotified(String cycle){try{JSONObject timer=new JSONObject(Store.get(MainActivity.this).load()).optJSONObject("restTimer");return timer!=null&&cycle.equals(timer.optString("cycleId"))&&timer.optBoolean("notified",false);}catch(Exception ignored){return false;}}
        @JavascriptInterface public void keepScreenOn(boolean enabled){runOnUiThread(()->{if(enabled&&foreground)getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);});}
        // Feel layer haptics. performHapticFeedback follows the system touch-feedback setting and uses the
        // motor's tuned effects; "success" and "purr" are short sequences of those same effects.
        @JavascriptInterface public void haptic(String kind){runOnUiThread(()->{if(web==null)return;
            int tick=Build.VERSION.SDK_INT>=34?HapticFeedbackConstants.SEGMENT_TICK:HapticFeedbackConstants.CLOCK_TICK,confirm=Build.VERSION.SDK_INT>=30?HapticFeedbackConstants.CONFIRM:HapticFeedbackConstants.VIRTUAL_KEY;
            switch(kind==null?"":kind){
                case "tick":web.performHapticFeedback(tick);break;
                case "soft":web.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);break;
                case "confirm":web.performHapticFeedback(confirm);break;
                case "heavy":web.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS);break;
                case "success":web.performHapticFeedback(confirm);web.postDelayed(()->web.performHapticFeedback(tick),110);web.postDelayed(()->web.performHapticFeedback(confirm),220);break;
                case "purr":for(int i=0;i<4;i++)web.postDelayed(()->web.performHapticFeedback(tick),i*45L);break;
                default:
            }});}
        @JavascriptInterface public void vibrate(){Vibrator v=(Vibrator)getSystemService(VIBRATOR_SERVICE);if(v!=null)v.vibrate(VibrationEffect.createOneShot(90,VibrationEffect.DEFAULT_AMPLITUDE));}
        @JavascriptInterface public void playRestSound(){runOnUiThread(()->{android.media.ToneGenerator tone=new android.media.ToneGenerator(android.media.AudioManager.STREAM_NOTIFICATION,75);tone.startTone(android.media.ToneGenerator.TONE_PROP_BEEP,350);web.postDelayed(tone::release,500);});}
        // Today's plan: a JSON file an assistant writes in Drive, picked once and re-read on every resume.
        @JavascriptInterface public void choosePlan(){runOnUiThread(()->picker(Intent.ACTION_OPEN_DOCUMENT,"*/*",PLAN,null));}
        @JavascriptInterface public String planStatus(){SharedPreferences p=getSharedPreferences("plan",MODE_PRIVATE);try{return new JSONObject().put("connected",!p.getString("uri","").isEmpty()).put("name",p.getString("name","")).put("readAt",p.getLong("readAt",0)).put("error",p.getString("error","")).toString();}catch(Exception e){return "{}";}}
        @JavascriptInterface public void readPlan(){readPlanFile(false);}
        @JavascriptInterface public void disconnectPlan(){SharedPreferences p=getSharedPreferences("plan",MODE_PRIVATE);String uri=p.getString("uri","");if(!uri.isEmpty())try{getContentResolver().releasePersistableUriPermission(Uri.parse(uri),Intent.FLAG_GRANT_READ_URI_PERMISSION);}catch(Exception ignored){}p.edit().clear().apply();notice("已不再读取计划文件");}
        @JavascriptInterface public String backupVersions(){return Store.get(MainActivity.this).backupVersions().toString();}
        @JavascriptInterface public String recoveryVersion(String name){try{return Store.get(MainActivity.this).recoveryVersion(name);}catch(Exception e){return "null";}}
        @JavascriptInterface public boolean notificationsEnabled(){return ((NotificationManager)getSystemService(NOTIFICATION_SERVICE)).areNotificationsEnabled();}
        @JavascriptInterface public boolean isForeground(){return isVisible(MainActivity.this);}
        @JavascriptInterface public void requestNotifications(){runOnUiThread(()->{if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},31);});}
        @JavascriptInterface public String recovery(){try{File f=new File(getFilesDir(),"recovery.json");return f.exists()?Store.read(new FileInputStream(f),20*1024*1024):"null";}catch(Exception e){return "null";}}
    }
    @Override protected void onActivityResult(int request,int result,Intent intent){super.onActivityResult(request,result,intent);
        if(request==EXPORT){finishExport(result,intent);return;}
        if(request==CHECK_EXPORT){
            if(result==RESULT_OK)inspectExisting(DocumentExport.destination(intent));
            return;
        }
        if(result!=RESULT_OK||intent==null||intent.getData()==null&&intent.getClipData()==null)return;
        if(request==BACKUP){Uri uri=intent.getData();int flags=intent.getFlags()&(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            try{if((flags&Intent.FLAG_GRANT_WRITE_URI_PERMISSION)==0)throw new SecurityException();if((flags&Intent.FLAG_GRANT_READ_URI_PERMISSION)!=0)getContentResolver().takePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);else getContentResolver().takePersistableUriPermission(uri,Intent.FLAG_GRANT_WRITE_URI_PERMISSION);Backup.prefs(this).edit().putString("uri",uri.toString()).putBoolean("drive",uri.getAuthority()!=null&&uri.getAuthority().contains("com.google.android.apps.docs")).putString("name",name(uri)).putBoolean("pending",true).putString("error","").apply();Backup.schedule(this);Backup.kick(this);notice("自动备份已启用");}catch(Exception e){notice("该位置不支持持续写入，请重新选择备份文件");}
        }
        if(request==PLAN){Uri uri=intent.getData();try{getContentResolver().takePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION);getSharedPreferences("plan",MODE_PRIVATE).edit().putString("uri",uri.toString()).putString("name",name(uri)).putString("error","").apply();readPlanFile(true);}catch(Exception e){notice("这个位置不能持续读取，请从 Google Drive 选择计划文件");}}
        if(request==IMPORT){ArrayList<Uri> uris=new ArrayList<>();if(intent.getClipData()!=null){for(int n=0;n<Math.min(100,intent.getClipData().getItemCount());n++)uris.add(intent.getClipData().getItemAt(n).getUri());}else uris.add(intent.getData());Backup.IO.execute(()->{try{JSONArray files=new JSONArray();for(Uri uri:uris){String text=Store.read(getContentResolver().openInputStream(uri),20*1024*1024);byte[] digest=MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8));StringBuilder h=new StringBuilder();for(byte v:digest)h.append(String.format("%02x",v));files.put(new JSONObject().put("name",name(uri)).put("text",text).put("id","note-"+h));}event(new JSONObject().put("type","import").put("files",files));}catch(Exception e){notice("无法读取文件，请选择 Markdown 笔记或Setlog JSON 备份");}});}
    }
    private void readPlanFile(boolean fresh){SharedPreferences p=getSharedPreferences("plan",MODE_PRIVATE);String uri=p.getString("uri","");if(uri.isEmpty())return;
        Backup.IO.execute(()->{try{String text=Store.read(getContentResolver().openInputStream(Uri.parse(uri)),1024*1024);p.edit().putLong("readAt",System.currentTimeMillis()).putString("error","").apply();event(new JSONObject().put("type","plan").put("text",text).put("fresh",fresh));}catch(Exception e){p.edit().putString("error","计划文件暂时读不到，请检查网络或重新选择").apply();if(fresh)notice("计划文件读不到，请重新选择");}});}
    private String name(Uri uri) {
        return name(uri, "setlog-backup.json");
    }

    private String name(Uri uri, String fallback) {
        try (Cursor c = getContentResolver().query(uri,
                new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst() && !c.isNull(0)) return c.getString(0);
        } catch (RuntimeException ignored) {}
        return fallback;
    }
}
