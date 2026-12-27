---
published: false
---
# 项目记忆

本仓库维护 InTron 静态网址导航站。默认分支为 `master`，`.github/workflows/jekyll.yml` 构建站点并将产物推送到 `gh-pages`。Cloudflare Pages 从构建产物发布自定义域名 `s.intron.store`，可用 `/about` 核验关于页的当前版本。导航条目维护在 `_data/webstack.yml`，关于页由 `about.md` 和 `_layouts/about.html` 渲染。

关于页搜索框通过 `https://proxyweb.intron.store/intron/<协议>/<目标地址>` 跳转。用户确认 HTTPS 地址使用 `https/github.com/zy19970` 这样的路径，显式输入 HTTP 时使用 `/intron/http/`，不带协议时默认 HTTPS。搜索框在 Enter 时跳转，地址中的端口、子路径、查询参数和片段按原样传给浏览器。

会话记录见 [网址代理跳转格式修复](memory/sessions/2026-11-17-proxy-navigation.md)，最后归档为第 2 轮。

## 只读密码本

导航侧栏链接到 `password.html`，只读页从 `_data/passwords.yml` 读取逐条加密的配置。只在本地用 `_tools/encrypt.html` 生成配置，所有增删改均通过 Git 提交及原有 Jekyll 工作流完成。不保存主密码或可解密的哈希，不接入额外存储。v2 仅加密账号和网站密码。名称、网址和分类均为明文，离线工具可粘贴旧密文解密后编辑。保留 v1 读取支持。初始化不包含用户数据。使用说明见 [_tools/README.md](_tools/README.md)，兼容性测试为 `node _tests/vault.mjs`。

最近会话见 [只读密码本](memory/sessions/2026-12-27-vault.md)，归档至实施第 5 轮。访问按钮支持 HTTP 和 HTTPS，省略协议时默认用 HTTPS，复制时保留网址原文。HTTP 链接标注未加密。解锁后可按卡片复制名称、网址、账号和明文网站密码，每项一行。

空配置在当前构建环境中可能解析为 false，模板显式输出空数组。保留 `_data/passwords.yml` 的注释即可，无需样例记录。
