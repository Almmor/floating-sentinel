# 悬浮哨兵

多厂商 AI API 余额与运行消耗监控桌面悬浮窗工具。

支持 **DeepSeek** · **StepFun** · **云知声 (Unisound)** · **MiniMax** 四家厂商的 API Key 余额查询与运行消耗监控。

## 核心特性

- **Windows 任务栏固定** - 一键将应用固定到 Windows 任务栏
- **任务栏显示（类似 TrafficMonitor）** - 将余额信息真正嵌入 Windows 任务栏显示
- **鼠标穿透** - 启用后鼠标事件穿透窗口，观看视频时也能保持监控
- **透明背景** - 支持毛玻璃透明效果，悬浮在桌面不遮挡内容
- **悬浮置顶** - 窗口始终在最上层显示
- **系统托盘** - 最小化到托盘，后台运行
- **开机自启** - 设置后开机自动启动

## 功能列表

- 多厂商余额监控
- 运行消耗统计（本次运行 + 历史累计）
- 分栏设置界面
- 三种视图模式（正常 / 紧凑 / 极简）
- 六种界面风格（默认 / 野兽派 / 极简 / 奢华 / 纸印 / 霓虹）
- 深色/浅色主题切换
- 账户卡片拖拽排序
- 自动刷新（10s - 5min 可调）
- API Key 一键验证
- 数据 DPAPI 加密存储

## 支持的厂商

| 厂商 | 余额查询 | 说明 |
|------|----------|------|
| DeepSeek | ✓ | 余额 + 运行消耗统计 |
| StepFun | ✓ | 余额 + 账户类型 |
| 云知声 | - | API Key 有效性验证 |
| MiniMax | - | API Key 有效性验证 |

## 技术栈

| 层级 | 技术 |
|------|------|
| 框架 | Electron 33 |
| UI | React 18 + TypeScript 5.7 |
| 样式 | Tailwind CSS 3 |
| 动画 | Framer Motion 11 |
| 图表 | Recharts 2 |
| 构建 | Vite 6 + electron-builder |

## 安装

```bash
# 克隆项目
git clone https://github.com/xsh2026/floating-sentinel.git
cd floating-sentinel

# 安装依赖
npm install

# 开发模式
npm run dev

# 构建 Windows 安装包
npm run build:win
```

## 项目结构

```
floating-sentinel/
├── electron/
│   ├── main.ts      # Electron 主进程 — 窗口管理、IPC、厂商注册表
│   └── preload.ts   # contextBridge API
├── src/
│   ├── App.tsx      # 根组件
│   ├── main.tsx     # React 入口
│   ├── index.css    # Tailwind + CSS token 系统
│   ├── types/       # 类型定义
│   ├── context/     # 状态管理
│   ├── components/   # UI 组件
│   └── hooks/       # 业务逻辑
├── package.json
├── vite.config.ts
└── tailwind.config.js
```

## Windows 特性实现

### 任务栏固定

```typescript
app.setAppUserModelId('com.floating.sentinel')
```

### 任务栏显示（类似 TrafficMonitor）

将窗口真正嵌入 Windows 任务栏（`Shell_TrayWnd`），在任务栏上显示各账户余额，任务栏会为窗口腾出空间，效果与 TrafficMonitor 一致。实现依赖 `resources/taskbar-embed.exe`（C# 编译的 Win32 辅助工具，通过 `SetParent` 将窗口挂载到任务栏）。

```typescript
// 嵌入任务栏
execFile('taskbar-embed.exe', [hwnd, 'embed'])

// 退出任务栏
execFile('taskbar-embed.exe', [hwnd, 'detach'])
```

### 鼠标穿透

```typescript
// 启用穿透
mainWindow.setIgnoreMouseEvents(true, { forward: false })

// 禁用穿透
mainWindow.setIgnoreMouseEvents(false)
```

### 透明背景

```typescript
mainWindow = new BrowserWindow({
  transparent: true,
  frame: false,
  // ...
})
```

## 安全

- 渲染进程通过 `contextBridge` 暴露的 `window.electronAPI` 与主进程通信
- 启用 `contextIsolation`，禁用 `nodeIntegration`
- API Key 使用系统 `safeStorage` (DPAPI) 加密存储

## 许可证

本项目基于 MIT 许可证开源。

```
MIT License

Copyright (c) 2026 xsh2026

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 致谢

本项目基于 [api-monitor](https://github.com/xsh2026/api-monitor) 开发，在其基础上增加了 Windows 任务栏固定、鼠标穿透、透明背景等 Windows 专用特性。
