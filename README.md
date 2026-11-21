# mmxcode-auth

把 magpie 接到自己的 **mmxcode 网关**上：聊天走网关（轮转、多账号、故障转移都在网关里），余额卡片问网关要（一次请求答完）。

## 它是什么

magpie 的 provider 插件。一个包里装着三个 provider —— 网关讲三种协议，magpie 一个 provider 只能说一种：

| provider id | magpie 里的名字 | 说什么 |
|---|---|---|
| `mmxcode` | MMXCode 网关 | Anthropic 的 `/v1/messages`（Claude Code） |
| `mmxcode-chat` | MMXCode 网关（chat） | OpenAI 的 `/v1/chat/completions` |
| `mmxcode-codex` | MMXCode 网关（responses） | OpenAI 的 `/v1/responses`（Codex） |

三个是同一个网关、同一个地址、同一把 key；装一次插件，三个都在。

插件里没有 MiniMax 的账号、令牌和签名 —— 那些全在网关里。插件只认得两样东西：

- **网关的地址**（默认 `http://127.0.0.1:8080`，也可以用环境变量 `MMXCODE_BASE` 指）；
- **一把聊天用的 key**（网关后台 `/keys` 申请的；网关一把 key 都没有的时候可以留空）。

## 怎么装

一条命令：

```sh
magpie plugin add github:lingoo12138/mmxcode-auth
```

magpie 把这个仓库当成一个 npm 包装下来，照着 `package.json` 的 `main` 找到
`index.mjs`。

装的是插件，不含网关 —— 插件要问的那个网关在
[lingoo12138/mmxcode](https://github.com/lingoo12138/mmxcode)，得先把它跑起来
（`docker compose up -d --build`，或者直接跑那个二进制）。网关没起来的时候
签入会直接说「网关连不上」。

自己改插件的话，从源码装（改完重启 magpie 就生效）：

```sh
git clone https://github.com/lingoo12138/mmxcode-auth.git
magpie plugin add ./mmxcode-auth
```

装完在 magpie 里签入三个 provider，都填同一个网关地址和同一把聊天 key
（要是不用某一种协议，只签那一个也行 —— 三个各自独立）。

不想点表单就喂给它 —— 地址、key、账号 id，一行一个：

```sh
printf 'http://127.0.0.1:8080\nsk-xxx\n\n' | magpie plugin login mmxcode
printf 'http://127.0.0.1:8080\nsk-xxx\n\n' | magpie plugin login mmxcode-chat
printf 'http://127.0.0.1:8080\nsk-xxx\n\n' | magpie plugin login mmxcode-codex
```

网关一把 key 都没有的时候，key 那一行留空（`printf 'http://127.0.0.1:8080\n\n\n'`）。

签入的时候它会真打一次网关：网关没起来就直接说「网关连不上」，不会给你
留一个半签入的账号。

## 签入的时候问三样

| 问的 | 是什么 | 留空的话 |
|---|---|---|
| 网关地址 | 网关在哪儿，比如 `http://127.0.0.1:8080` | `http://127.0.0.1:8080` |
| 聊天用的 key | 后台 `/keys` 申请的那把 | 网关一把 key 都没有的时候可以留空 |
| **账号 id** | magpie 里显示这个账号的名字 | **用网关地址当名字** |

账号 id 留空的话，magpie 的账号列表里显示的就是那个地址 —— 一眼看得见是哪个网关。

想加另一个网关（或者同一把网关、另一把 key），再签入一次就是一个新的账号；不要了在 magpie 里删掉那个账号。

## 协议：一个协议一个 provider

网关对外讲三种协议：

| 协议 | 路径 |
|---|---|
| Anthropic | `/v1/messages` |
| Chat Completions | `/v1/chat/completions` |
| Responses | `/v1/responses` |

magpie 按**模型的 AI SDK 包**认一个 provider 讲哪种协议（`internal/provider/plugins.go` 的 `pluginProtocol`）：

| provider id | AI SDK 包 | magpie 认定的协议 | 谁用 |
|---|---|---|---|
| `mmxcode` | `@ai-sdk/anthropic` | Anthropic | Claude Code |
| `mmxcode-chat` | `@ai-sdk/openai-compatible` | Chat Completions | 只讲 chat 的客户端、脚本 |
| `mmxcode-codex` | `@ai-sdk/openai` | Responses | Codex |

- 所以驱动 Codex 的是 `mmxcode-codex`，Claude Code 用 `mmxcode`，两者都是**原样送到网关**，不用 magpie 翻译。
- magpie 的 agent 选模型时可以跨 provider 挑；要哪种协议就挑那个 provider 下的同名模型。
- **直接指网关的客户端**（不经过 magpie）按自己的协议说话：三种都收。

### 新版 magpie：签一个就够

模型行里还有一处 `also`：「这个模型还能在另外两种协议上讲」。宿主从
**v0.1.4656**（2026-11-21）起认它：

| magpie | 签一次 `mmxcode` 能讲 | 要签几个 |
|---|---|---|
| ≥ v0.1.4656 | Anthropic + chat + responses | 一个 |
| 更早的 | 只有 Anthropic | 三个各签一次 |

新版本上，三个 provider 的模型都报着 `also`，所以签入哪一个都讲三种协议
—— 签一次、一张卡、列表里一个条目就够了。旧版本不认 `also`，就老老实实
按三个 id 签三次（地址和 key 一样）。

## 卡片

卡片挂在 `mmxcode`（Anthropic 那个）上 —— 三个 provider 是同一个网关，记三遍没有意思。

卡片是网关给的，一个请求答完整个池子。上面是：

- **Credits**：全池的积分（`used` 是用掉的份额）；
- **账号**：几个账号、几个有读数、几个没读到；
- **有话说的账号**：用过积分的和用完的，按用得最多的排前，最多十个；
- **协议**：网关讲的三种。

没读到的账号不写成「0」—— 是「没读到」。

## 在 magpie 里改地址、密钥、协议

插件的 provider（**MMXCode 网关**）在 magpie 的供应商页面上**没有**「接口地址 / 接口密钥」那两个框 —— 那是宿主给**自建 provider** 的。插件的 provider 是 magpie 内部的一个 provider（宿主把它的地址换成 `plugin://`，所以编辑器的「端点」那一栏也不出现）：它的地址和密钥在签入的时候问，换地址就再签入一次。

要一个能改地址、密钥、每把 key 选协议的页面，把网关加成**自建 provider**：

```sh
magpie provider add mmxcode-direct id=mmxcode-direct "name=MMXCode 网关（直连）" \
  anthropic=http://127.0.0.1:8080 \
  chat=http://127.0.0.1:8080/v1 \
  responses=http://127.0.0.1:8080/v1 \
  key=sk-… \
  models.url=http://127.0.0.1:8080/v1/models \
  balance="http://127.0.0.1:8080/v1/usage?refresh=1" balance.path=balance
```

那一页上就有了：

- **接口地址**：分协议的几张标签页（Anthropic 兼容 / OpenAI 兼容 / OpenAI Responses / Gemini 兼容）—— 网关三种都收；
- **接口密钥**：密钥那一行，可以改地址、换 key、再加一把；
- **协议**：每把 key 旁边一个下拉（任意协议 / Anthropic / Chat Completions / Responses）—— 填了三个协议地址它就有得选；
- **余额**：从网关的 `/v1/usage` 读。

两个供应商的分工：

| | MMXCode 网关（插件，三个 provider） | MMXCode 网关（直连，自建） |
|---|---|---|
| 模型 | 有 | 有 |
| 协议 | 三种，各一个 provider | 三种，每把 key 选 |
| 一段对话黏在一个账号上 | 有（插件送 `X-Session-Id`） | 没有（宿主不转发会话 id） |
| 用量卡片 | 有（挂在 `mmxcode` 上） | 只有余额 |
| 地址 / 密钥 / 协议能改 | 不能（在签入表单里） | 能 |

两个都在模型列表里，agent 各挑一个用。

## 它跟 magpie 自带的 minimax-code-global 差在哪

| | minimax-code-global | mmxcode（这个） |
|---|---|---|
| 账号在哪 | magpie 自己拿着 | 网关里 |
| 余额卡片 | 逐个账号去问 MiniMax（账号一多就卡） | 问网关一次 |
| 签到 | magpie 里有按钮 | 没有（签到是网关自己的活） |
| 工具、搜索 | 有 | 没有 |

几个 provider 并存：`minimax-code-global` 还在，`mmxcode` / `mmxcode-chat` / `mmxcode-codex` 是另外三个 id。要不要卸掉前者是用户的事。

## English

A magpie provider plugin that points magpie at **your own mmxcode gateway**: chat goes through the gateway (rotation, many accounts and failover live there), and the balance card is one request to the gateway.

The plugin holds no MiniMax account, token or signature — the gateway holds those. It knows the gateway's address (default `http://127.0.0.1:8080`, or the `MMXCODE_BASE` environment variable) and a chat key (one you apply for in the gateway's console; leave it empty when the gateway has no keys at all).

```sh
magpie plugin add github:lingoo12138/mmxcode-auth
```

magpie installs the repository as one npm package and loads `index.mjs`
through the `package.json` at its root. What it installs is the plugin only —
the gateway it talks to lives in
[lingoo12138/mmxcode](https://github.com/lingoo12138/mmxcode) and has to be
running (signing in says so plainly when it is not). Working on the plugin
itself? Install it from a clone instead:
`magpie plugin add ./mmxcode-auth`.

The package gives three providers, one per protocol the gateway speaks: `mmxcode` (Anthropic, `@ai-sdk/anthropic`), `mmxcode-chat` (`@ai-sdk/openai-compatible`) and `mmxcode-codex` (`@ai-sdk/openai`, Responses — Codex). magpie picks a provider's protocol from its models' AI SDK package, and a plugin provider speaks one protocol, so three ids are what it takes on today's host. Sign in to each (same address, same key; each is independent) — or just the ones you use:
```sh
printf 'http://127.0.0.1:8080\nsk-xxx\n\n' | magpie plugin login mmxcode
printf 'http://127.0.0.1:8080\nsk-xxx\n\n' | magpie plugin login mmxcode-chat
printf 'http://127.0.0.1:8080\nsk-xxx\n\n' | magpie plugin login mmxcode-codex
```

Signing in asks for three things: the gateway's address, the chat key, and the **account id** — the name magpie shows for that account (leave it empty and the address becomes the name). The credits card hangs on `mmxcode` alone. Clients that point at the gateway directly can use any of the three protocols.

The models also say `also` — the packages of the other two protocols. magpie reads that from **v0.1.4656** (2026-11-21) on: there, one sign-in (to any of the three) serves all three protocols, so one entry and one card are enough. Older hosts ignore `also`, and each id then speaks only its own protocol.

The plugin's provider page has no address or key field of its own — that is a host feature for providers you added yourself (a custom provider). Add the gateway as a custom provider to get one:

```sh
magpie provider add mmxcode-direct id=mmxcode-direct "name=MMXCode 网关（直连）" \
  anthropic=http://127.0.0.1:8080 chat=http://127.0.0.1:8080/v1 responses=http://127.0.0.1:8080/v1 \
  key=sk-… models.url=http://127.0.0.1:8080/v1/models \
  balance="http://127.0.0.1:8080/v1/usage?refresh=1" balance.path=balance
```

That page has the endpoint (one tab per protocol), the key, a protocol per key, and the balance read from the gateway.

It has no check-in button (checking in is the gateway's job) and no tools. It runs beside magpie's own `minimax-code-global`, under the provider ids `mmxcode`, `mmxcode-chat` and `mmxcode-codex`.
