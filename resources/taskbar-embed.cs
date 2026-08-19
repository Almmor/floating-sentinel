using System;
using System.Runtime.InteropServices;

public class TaskbarEmbed
{
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern IntPtr FindWindow(string lpClassName, string lpWindowName);

    [DllImport("user32.dll")]
    static extern IntPtr SetParent(IntPtr hWndChild, IntPtr hWndNewParent);

    [DllImport("user32.dll")]
    static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

    [DllImport("user32.dll")]
    static extern bool MoveWindow(IntPtr hWnd, int X, int Y, int nWidth, int nHeight, bool bRepaint);

    [DllImport("user32.dll")]
    static extern int GetWindowLong(IntPtr hWnd, int nIndex);

    [DllImport("user32.dll")]
    static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);

    [DllImport("user32.dll")]
    static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

    [DllImport("user32.dll")]
    static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [StructLayout(LayoutKind.Sequential)]
    struct RECT { public int Left, Top, Right, Bottom; }

    const int GWL_STYLE = -16;
    const int WS_CHILD = 0x40000000;
    const int WS_VISIBLE = 0x10000000;
    const int SW_SHOW = 5;

    static int Main(string[] args)
    {
        if (args.Length < 2)
        {
            Console.WriteLine("Usage: TaskbarEmbed <hwnd> <embed|detach>");
            return 1;
        }

        IntPtr hwnd;
        try
        {
            hwnd = new IntPtr(long.Parse(args[0]));
        }
        catch
        {
            Console.WriteLine("ERROR: invalid hwnd");
            return 1;
        }

        string mode = args[1].ToLower();

        if (mode == "embed")
        {
            IntPtr taskbar = FindWindow("Shell_TrayWnd", null);
            if (taskbar == IntPtr.Zero)
            {
                Console.WriteLine("ERROR: Shell_TrayWnd not found");
                return 1;
            }

            // 设置 WS_CHILD 样式
            int style = GetWindowLong(hwnd, GWL_STYLE);
            SetWindowLong(hwnd, GWL_STYLE, style | WS_CHILD | WS_VISIBLE);

            // 嵌入任务栏
            SetParent(hwnd, taskbar);

            // 定位到任务栏右侧（托盘区域左侧）
            RECT tray;
            GetWindowRect(taskbar, out tray);
            int trayW = tray.Right - tray.Left;
            int trayH = tray.Bottom - tray.Top;
            int width = 300;
            int height = trayH;
            int x = tray.Left + trayW - width - 120;
            int y = tray.Top;

            MoveWindow(hwnd, x, y, width, height, true);
            ShowWindow(hwnd, SW_SHOW);
            Console.WriteLine("OK: embedded x=" + x + " y=" + y + " w=" + width + " h=" + height);
            return 0;
        }
        else if (mode == "detach")
        {
            IntPtr desktop = FindWindow("Progman", null);
            if (desktop != IntPtr.Zero)
            {
                SetParent(hwnd, desktop);
            }
            int style = GetWindowLong(hwnd, GWL_STYLE);
            SetWindowLong(hwnd, GWL_STYLE, style & ~WS_CHILD);
            Console.WriteLine("OK: detached");
            return 0;
        }

        Console.WriteLine("ERROR: unknown mode");
        return 1;
    }
}
