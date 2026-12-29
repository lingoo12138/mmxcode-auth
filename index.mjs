// mmxcode: magpie 的 provider 插件，聊天和余额卡片都指向自己的网关。
//
// 插件里没有 MiniMax 的账号、令牌和签名 —— 那些都在网关里。插件只认
// 得两样东西：网关的地址，和一把聊天用的 key。
//
// 它跟 magpie 自带的 minimax-code-global 的分别：那个插件 magpie 自
// 己拿着账号的令牌去问 MiniMax，账号一多卡片就卡死；我们把查询都留
// 在网关里，卡片是一个请求。
//
// 网关讲三种协议：Anthropic 的 /v1/messages、OpenAI 的
// /v1/chat/completions、OpenAI 的 /v1/responses（Codex）。magpie 按
// 模型的 AI SDK 包认它走哪一条路（internal/provider/plugins.go 的
// pluginProtocol）：@ai-sdk/anthropic 是 Anthropic，
// @ai-sdk/openai 是 Responses，别的（例如 @ai-sdk/openai-compatible）
// 是 chat completions。
//
// 所以这里导出三个插件函数，一个 provider 一种协议 —— 每个都报上另外
// 两种（模型行的 also）。新的 magpie（v0.1.4656 起的）认 also：签入
// 哪一个，那一个就三种协议都讲，签一次就够。旧的不认 also，一个
// provider 只讲自己那一种：那就三个 id 各顶一种，各签一次。

const DEFAULT_BASE = "http://127.0.0.1:8080"
const BASE_ENV = "MMXCODE_BASE"
const KEY_ENV = "MMXCODE_KEY"

// ALSO are the AI SDK packages of the other APIs the gateway serves the
// model on besides its own (NPM), as the packages name them.
//
// 新版 magpie 的模型行认这个（internal/provider/plugins.go 的
// pluginProtocols）：模型自己的 npm 是哪种协议，再加 also 里的，每种
// 都成一个地址。宿主是 2026-11-21 那版（v0.1.4656）才有的；旧的那
// 版不认 also，一个 provider 就只讲 npm 那一种 —— 那三个 provider
// （mmxcode / mmxcode-chat / mmxcode-codex）补的就是这个缺。
//
// 所以每个 provider 都报上另外两种：新的 magpie 上，签入哪一个都能讲
// 三种协议；旧的上只讲它自己那一种，另外两个 id 各顶一种。
const ALSO = {
  "@ai-sdk/anthropic": ["@ai-sdk/openai-compatible", "@ai-sdk/openai"],
  "@ai-sdk/openai-compatible": ["@ai-sdk/anthropic", "@ai-sdk/openai"],
  "@ai-sdk/openai": ["@ai-sdk/anthropic", "@ai-sdk/openai-compatible"],
}

// The providers this package gives, one per protocol the gateway speaks.
//
// 同一个网关，三种说法。id 是 magpie 里认的名字；npm 决定 magpie 把
// 客户端从哪扇门进来的请求送到这个 provider 上。
const PROVIDERS = [
  {
    id: "mmxcode",
    name: "MMXCode 网关",
    npm: "@ai-sdk/anthropic",
    protocol: "Anthropic 的 /v1/messages",
    also: ALSO["@ai-sdk/anthropic"],
  },
  {
    id: "mmxcode-chat",
    name: "MMXCode 网关（chat）",
    npm: "@ai-sdk/openai-compatible",
    protocol: "OpenAI 的 /v1/chat/completions",
    also: ALSO["@ai-sdk/openai-compatible"],
  },
  {
    id: "mmxcode-codex",
    name: "MMXCode 网关（responses）",
    npm: "@ai-sdk/openai",
    protocol: "OpenAI 的 /v1/responses（Codex）",
    also: ALSO["@ai-sdk/openai"],
  },
]

// The models the gateway is known to have, for when it cannot be asked.
//
// 兜底的那一份：网关答得出的时候用它自己的（`GET /v1/models`）。
const MODELS = [
  { id: "MiniMax-M3.1-Flash", name: "M3.1-Flash", context: 1048576, output: 524288, inputs: ["text", "image", "video"], thinking: "forced_on", efforts: ["low", "medium", "high", "xhigh", "max"] },
  { id: "MiniMax-M3", name: "M3", context: 1048576, output: 524288, inputs: ["text", "image", "video"], thinking: "switchable", efforts: [] },
  // 站点的名单上现在没有 M2.7 了，可是它还答得了：少了它，客户端照着
  // 名单挑就挑不到这个模型（网关自己的那份名单里也有这两个）。
  { id: "MiniMax-M2.7", name: "M2.7", context: 200000, output: 128000, inputs: ["text"], thinking: "on", efforts: [] },
  { id: "MiniMax-M2.7-highspeed", name: "M2.7-highspeed", context: 200000, output: 128000, inputs: ["text"], thinking: "on", efforts: [] },
]

// baseOf gives the gateway's address.
//
// 签入的时候问的地址存进了签到的 metadata；没有就问环境变量；再没有
// 就是本机的那个默认地址。末尾的斜杠去掉：底座后面还要接路径。
// 空着的地址算是没有：提示里写着默认值，答个空就用它。
const baseOf = (a) => {
  const b = a?.base ?? a?.metadata?.base ?? process.env[BASE_ENV] ?? DEFAULT_BASE
  const s = String(b ?? "").trim()
  return (s || DEFAULT_BASE).replace(/\/+$/, "")
}

// keyOf gives the chat key.
//
// magpie 自己问用户要那把 key，存成签到的 key；签入的时候给的（提示里
// 的或环境变量里的）也算。
const keyOf = (a) => {
  const k = a?.metadata?.key ?? a?.key ?? process.env[KEY_ENV] ?? ""
  return typeof k === "string" ? k.trim() : ""
}

// headersFor gives the headers the gateway wants.
//
// 网关认 x-api-key，也认 Authorization: Bearer。magpie 的 Anthropic
// SDK 发的就是 x-api-key；OpenAI 的那两个发 Bearer，网关两个都认。
const headersFor = (key) => {
  const h = {}
  if (key) h["x-api-key"] = key
  return h
}

// variantsOf are a model's reasoning levels, as @ai-sdk/anthropic options.
//
// "none" 是把思考关掉（模型自己说关得掉的时候）；其余的是思考的档位。
//
// 名单里的 "none" 和 "default" 是占位，不是档位，滤掉它们：不然
// efforts 里一个 "none" 就把关掉思考的那一档盖掉，变成"adaptive 思考
// + effort=none" —— 选它的人以为关了思考，其实没关。参考插件在读活
// 名单的时候就这么滤（minimax/index.mjs:266）。
function variantsOf(thinking, efforts) {
  const out = {}
  if (thinking === "switchable") out.none = { thinking: { type: "disabled" } }
  const levels = efforts.filter((e) => {
    const s = String(e).trim().toLowerCase()
    return s !== "none" && s !== "default"
  })
  if (levels.length) {
    for (const e of levels) out[e] = { thinking: { type: "adaptive" }, effort: e }
  } else if (thinking === "switchable") {
    out.high = { thinking: { type: "adaptive" } }
  }
  return out
}

// rowOf gives one model as magpie's provider wants it.
//
// 网关的名单带元数据：context/output、能不能读图、思考档位。magpie 要
// 的就是这些。
//
// api.url 是网关的底座接 /v1：三种协议的 SDK 都在它后面接自己的路径
// （/messages、/chat/completions、/responses），网关三条都答。
//
// also 说的是「这个模型还能在别的协议上讲」：新 magpie 认它，宿主就
// 给这个 provider 也开上 chat 和 responses 的地址 —— 一个 provider，
// 三种协议，签一次就够了。
function rowOf(m, base, provider) {
  const inputs = Array.isArray(m.modalities?.input) && m.modalities.input.length ? m.modalities.input : ["text"]
  const efforts = Array.isArray(m.efforts) ? m.efforts : []
  const thinking = typeof m.thinking === "string" ? m.thinking : "off"
  const limit = m.limit ?? {}
  const variants = variantsOf(thinking, efforts)
  return {
    id: m.id,
    providerID: provider.id,
    name: m.name ?? m.id,
    api: { id: m.id, url: base + "/v1", npm: provider.npm },
    also: provider.also ?? [],
    status: "active",
    headers: {},
    options: {},
    cost: { input: 0, output: 0, cache: { read: 0, write: 0 } },
    limit: { context: limit.context ?? 0, output: limit.output ?? 0 },
    capabilities: {
      temperature: true,
      reasoning: m.reasoning === true || thinking !== "off",
      attachment: inputs.length > 1,
      toolcall: true,
      input: {
        text: true,
        image: inputs.includes("image"),
        audio: inputs.includes("audio"),
        video: inputs.includes("video"),
        pdf: inputs.includes("pdf"),
      },
      output: { text: true, image: false, audio: false, video: false, pdf: false },
      interleaved: false,
    },
    release_date: "",
    variants,
  }
}

// configRowOf gives one model as magpie's config wants it.
//
// The config hook's models are a smaller shape than the rows the models
// hook gives: the host reads the names it knows (reasoning, tool_call,
// attachment, modalities, limit, cost, variants) and fills the rest in
// itself. A full row loses them.
//
// 配的是配置形状：宿主照着这些名字读（reasoning、tool_call、
// attachment、modalities、limit、cost、variants），剩下的它自己补。塞
// 一整行进去，这些名字就没人读了 —— 图读不了、思考也没有。
function configRowOf(m, provider) {
  const inputs = Array.isArray(m.inputs) && m.inputs.length ? m.inputs : ["text"]
  const efforts = Array.isArray(m.efforts) ? m.efforts : []
  return {
    name: m.name,
    reasoning: m.thinking !== "off",
    tool_call: true,
    attachment: inputs.length > 1,
    modalities: { input: inputs, output: ["text"] },
    limit: { context: m.context ?? 0, output: m.output ?? 0 },
    cost: { input: 0, output: 0, cache_read: 0, cache_write: 0 },
    variants: variantsOf(m.thinking, efforts),
    // 宿主也读配置里的 also（host.js 的 info()）：新旧 magpie 都能用。
    ...(provider?.also?.length ? { also: provider.also } : {}),
  }
}

// configRowsOf gives the built-in models as config entries.
function configRowsOf(models, provider) {
  const out = {}
  for (const m of models) out[m.id] = configRowOf(m, provider)
  return out
}

// modelsOf asks the gateway for its model list.
//
// 答不出来的时候是空的：调用方摆兜底的那一份。
async function modelsOf(base, key) {
  try {
    const res = await globalThis.fetch(base + "/v1/models", { headers: headersFor(key) })
    if (!res.ok) return []
    const body = await res.json()
    return Array.isArray(body?.data) ? body.data : []
  } catch {
    return []
  }
}

// authorize tries the gateway once, so that a sign-in that cannot work
// says why.
//
// 网关一把 key 都没有的时候它自己认：聊天接口不鉴权，答的是 200 —— 那
// 把 key 可以不填。网关有 key 的时候，没给对就答 401：那说明这次没给
// 上，签入不能算成功（magpie 会把这样的账号记成签入失效，用户连原因
// 都看不到）。
async function authorize(base, key) {
  try {
    const res = await globalThis.fetch(base + "/v1/models", { headers: headersFor(key) })
    if (res.ok) return { type: "success", key: key || undefined, metadata: { base } }
    if (res.status === 401 || res.status === 403) {
      if (key) {
        return { type: "failed", error: "网关拒绝了这把 key —— 它开的是哪扇门？聊天接口要聊天 key，后台登录 key 也行" }
      }
      return { type: "failed", error: "网关要一把 key：聊天接口要聊天 key（后台 /keys 申请的），后台登录 key 也行" }
    }
    return { type: "failed", error: `网关答了 HTTP ${res.status}` }
  } catch (e) {
    return { type: "failed", error: `网关连不上：${base}（${e?.message ?? e}）` }
  }
}

// usageCard asks the gateway for its card: the credits and the plan of
// every account behind it.
//
// 只挂在第一个 provider 上。三个 provider 指的是同一个网关，卡片记
// 三遍没有意思；magpie 的卡是 per-provider 的，挑一个看着就够。
async function usageCard(getAuth) {
  const auth = await getAuth()
  const base = baseOf(auth)
  const key = keyOf(auth)
  try {
    // refresh=1 是要现读。网关那一侧只现读最热的几个，有预算，
    // 所以卡片不会等。
    const res = await globalThis.fetch(base + "/v1/usage?refresh=1", { headers: headersFor(key) })
    if (!res.ok) return { error: `网关答了 HTTP ${res.status}` }
    return await res.json()
  } catch (e) {
    return { error: e?.message ?? String(e) }
  }
}

// pluginOf makes the plugin for one protocol.
//
// 它是一个导出的异步函数：magpie 的宿主调它一次，拿到钩子。三个导出
// 各自是一个 provider；除了 id/npm/名字，它们做的事一模一样。
function pluginOf(provider, { usage = false } = {}) {
  const { id, name, npm, protocol } = provider
  return async ({ client, magpie } = {}) => ({
    // the provider, its package and its models
    config: async (config) => {
      config.provider ??= {}
      config.provider[id] ??= {}
      const p = config.provider[id]
      p.name ??= name
      // 网关讲哪种协议，就配哪个 AI SDK 包
      p.npm ??= npm
      p.api ??= DEFAULT_BASE + "/v1"
      p.models = { ...configRowsOf(MODELS, provider), ...(p.models ?? {}) }
    },

    // the conversation's id, which the gateway binds to an account
    "chat.headers": async (input, output) => {
      const said = input?.model?.providerID ?? input?.provider?.info?.id
      if (said !== id || !input?.sessionID) return
      // 网关认的头是 X-Session-Id / X-Conversation-Id / X-Session-Id-Codex
      // / Session-Id，第一个优先。有了它，一段对话黏在一个账号上。
      output.headers["X-Session-Id"] = input.sessionID
    },

    provider: {
      id,
      // the gateway's own list, when it answers; else the list above
      async models(p, { auth } = {}) {
        const base = baseOf(auth)
        const list = await modelsOf(base, keyOf(auth))
        if (!list.length) return p.models
        const rows = {}
        for (const m of list) rows[m.id] = rowOf(m, base, provider)
        return { ...p.models, ...rows }
      },
    },

    auth: {
      provider: id,
      methods: [
        {
          // We ask for the address and the key ourselves.
          //
          // magpie 自己不问 key（keyless），我们问：网关的地址和聊天用的
          // 那把 key 都是提示的答案，authorize 拿得到，才谈得上"打一次
          // 网关，说清它在不在、它收不收"。没有提示，authorize 拿到的
          // 永远是空对象，地址只能从环境变量里来。
          type: "api",
          label: name,
          keyless: true,
          placeholder: "sk-…（网关一把 key 都没有的时候可以留空）",
          prompts: [
            { type: "text", key: "base", message: `网关地址（${protocol}；默认 http://127.0.0.1:8080）` },
            { type: "password", key: "key", required: false, message: "聊天用的 key（后台 /keys 申请的；网关一把 key 都没有的时候可以留空）" },
            { type: "text", key: "label", required: false, message: "账号 id（magpie 里显示的名字；留空就用网关地址）" },
          ],
          async authorize(inputs = {}) {
            const base = baseOf(inputs)
            const key = keyOf(inputs)
            const label = typeof inputs?.label === "string" ? inputs.label.trim() : ""
            const res = await authorize(base, key)
            if (res.type !== "success") return res
            // magpie names an account by accountId, else by metadata.email:
            // the label the user gave is the name it will know it by.
            // magpie 给账号起名字用的是 accountId，没有就 metadata.email
            // —— 用户给的那个名字得落在 email 上，账号才认得出来。没给
            // 名字就用网关地址：账号列表里一眼看得见是哪个网关。
            return { ...res, metadata: { ...res.metadata, email: label || base } }
          },
        },
      ],

      // what each request goes out with
      async loader(getAuth) {
        const auth = await getAuth()
        const base = baseOf(auth)
        const key = keyOf(auth)
        return {
          // 三种协议的 SDK 都在 /v1 后面接自己的路径：Anthropic 接
          // /messages，chat 接 /chat/completions，Responses 接 /responses。
          // 网关三条都答。
          baseURL: base + "/v1",
          apiKey: key,
          headers: headersFor(key),
        }
      },

      // the gateway's card: the credits and the plan of every account
      // behind it, in one answer
      ...(usage ? { usage: usageCard } : {}),
    },
  })
}

// MMXCodePlugin speaks Anthropic's /v1/messages. It carries the card.
export const MMXCodePlugin = pluginOf(PROVIDERS[0], { usage: true })

// MMXCodeChatPlugin speaks OpenAI's /v1/chat/completions.
export const MMXCodeChatPlugin = pluginOf(PROVIDERS[1])

// MMXCodeCodexPlugin speaks OpenAI's /v1/responses, which Codex uses.
export const MMXCodeCodexPlugin = pluginOf(PROVIDERS[2])

export default MMXCodePlugin
