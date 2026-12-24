# ghfix — 本机访问 github.com 的 SNI 绕行小工具

## 它解决什么问题

在部分网络环境下，`github.com` 的网页打不开（TLS 握手带 `github.com` 这个 SNI 时被阻断），
但 `api.github.com`、`codeload.github.com`、`github.dev` 以及**不带 SNI 的 TLS 握手**都能正常连通。

`ghfix` 在本机起一个 HTTP 代理（`127.0.0.1:8899`）：

```
浏览器 --HTTP 代理--> proxy.js（自签证书终止 TLS）--不带 SNI 的 TLS--> GitHub
```

浏览器只看到本地自签证书，所以用专用 Edge 配置 + `--ignore-certificate-errors` 启动，
不修改系统代理、不写 hosts、不装任何软件，用完关窗口即可。

## 文件

| 文件 | 说明 |
|---|---|
| `proxy.js` | 本地代理（Node.js，无第三方依赖，需要 Node 18+） |
| `cert.pem` / `key.pem` | 本地自签证书（仅用于本机 TLS 终止，可随时用 openssl 重新生成） |
| `start-ghfix.bat` | Windows 一键启动：起代理 + 打开专用 Edge 窗口 |
| `proxy.log` | 运行日志（不上传，本地生成） |
| `edge-profile/` | 专用 Edge 配置目录（不上传，本地生成） |

## 用法（Windows）

1. 双击 `start-ghfix.bat`（需要已安装 Node.js）。
2. 会弹出一个 Edge 窗口；如提示证书不受信任，点「高级 → 继续前往」。
3. 首次使用需在该窗口登录 GitHub（配置存在 `edge-profile/`，下次免登录）。
4. 用完直接关掉窗口；要停代理可在任务管理器结束 `node.exe`。

手动启动等价命令：

```bash
node proxy.js
# 另开一个窗口：
"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" ^
  --proxy-server="http://127.0.0.1:8899" ^
  --ignore-certificate-errors ^
  --user-data-dir="D:\path\to\ghfix\edge-profile" ^
  --no-first-run --no-default-browser-check ^
  "https://github.com/"
```

## 说明与注意

- 代理**只对本机 127.0.0.1 监听**，不是全局 VPN，不影响系统其他程序上网。
- 匹配 `github.com / *.github.com / *.githubusercontent.com / *.githubassets.com` 的域名走「去 SNI 上游」；
  其余 HTTPS 域名走普通隧道直连。
- `--ignore-certificate-errors` 只作用于这个专用 Edge 配置窗口，不要用在你日常浏览器上。
- `key.pem` 只是本机自签证书私钥，不是任何账号凭据；担心泄露可自行删除并重新生成：
  `openssl req -x509 -newkey rsa:2048 -nodes -keyout key.pem -out cert.pem -days 365 -subj "//CN=github.com"`
- 原理仅为绕过 SNI 关键词过滤，仅供个人网络排障使用。
