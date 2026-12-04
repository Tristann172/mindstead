using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;

internal static class Program
{
    private static int FindFreePort(int preferred)
    {
        try
        {
            var probe = new TcpListener(IPAddress.Loopback, preferred);
            probe.Start();
            probe.Stop();
            return preferred;
        }
        catch
        {
            var probe = new TcpListener(IPAddress.Loopback, 0);
            probe.Start();
            int port = ((IPEndPoint)probe.LocalEndpoint).Port;
            probe.Stop();
            return port;
        }
    }

    private static string FindBrowserExecutable()
    {
        string[] candidates = new[]
        {
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Microsoft\Edge\Application\msedge.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Microsoft\Edge\Application\msedge.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Microsoft\Edge\Application\msedge.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Google\Chrome\Application\chrome.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Google\Chrome\Application\chrome.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Google\Chrome\Application\chrome.exe"),
        };

        foreach (string path in candidates)
        {
            if (!string.IsNullOrEmpty(path) && File.Exists(path)) return path;
        }
        return null;
    }

    [STAThread]
    private static void Main()
    {
        byte[] payload;
        using (Stream stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("play.html"))
        {
            if (stream == null)
            {
                MessageBox.Show("Không tìm thấy dữ liệu trò chơi được nhúng.", "Bờ Hồ Trăng Sương", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return;
            }
            using (var ms = new MemoryStream())
            {
                stream.CopyTo(ms);
                payload = ms.ToArray();
            }
        }

        int port = FindFreePort(18766);
        string prefix = "http://127.0.0.1:" + port + "/";
        var listener = new HttpListener();
        listener.Prefixes.Add(prefix);

        try
        {
            listener.Start();
        }
        catch (Exception ex)
        {
            MessageBox.Show("Không khởi động được máy chủ nội bộ:\n" + ex.Message, "Bờ Hồ Trăng Sương", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }

        var cts = new CancellationTokenSource();
        var serverThread = new Thread(() =>
        {
            while (!cts.IsCancellationRequested && listener.IsListening)
            {
                HttpListenerContext ctx;
                try
                {
                    ctx = listener.GetContext();
                }
                catch
                {
                    break;
                }

                ThreadPool.QueueUserWorkItem(_ =>
                {
                    try
                    {
                        var req = ctx.Request;
                        var res = ctx.Response;
                        res.ContentType = "text/html; charset=utf-8";
                        res.Headers["Cache-Control"] = "no-store";
                        res.ContentLength64 = payload.Length;
                        if (!string.Equals(req.HttpMethod, "HEAD", StringComparison.OrdinalIgnoreCase))
                        {
                            res.OutputStream.Write(payload, 0, payload.Length);
                        }
                        res.OutputStream.Close();
                    }
                    catch
                    {
                        try { ctx.Response.Abort(); } catch { }
                    }
                });
            }
        });
        serverThread.IsBackground = true;
        serverThread.Start();

        try
        {
            string browser = FindBrowserExecutable();
            if (browser != null)
            {
                string profileDir = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "BenSuongSurvival",
                    "AppProfile"
                );
                Directory.CreateDirectory(profileDir);

                var psi = new ProcessStartInfo
                {
                    FileName = browser,
                    Arguments = string.Format("--app=\"{0}\" --user-data-dir=\"{1}\" --window-size=1366,820 --no-first-run", prefix, profileDir),
                    UseShellExecute = false,
                };
                using (Process proc = Process.Start(psi))
                {
                    if (proc != null) proc.WaitForExit();
                }
            }
            else
            {
                Process.Start(new ProcessStartInfo { FileName = prefix, UseShellExecute = true });
                MessageBox.Show(
                    "Trò chơi đang chạy trong trình duyệt tại:\n" + prefix + "\n\nNhấn OK sau khi đóng trò chơi để tắt máy chủ nền.",
                    "Bờ Hồ Trăng Sương",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Information
                );
            }
        }
        finally
        {
            cts.Cancel();
            try { listener.Stop(); } catch { }
            try { listener.Close(); } catch { }
        }
    }
}
