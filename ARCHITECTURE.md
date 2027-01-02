# 项目架构

给改代码的人看的地图：东西在哪、每帧怎么走、往哪里加。约定见 [AGENTS.md](AGENTS.md)。

## 分层

| 目录 | 管什么 | 可以引用 |
| --- | --- | --- |
| `src/core` | 着色器公共段、渲染流程、几何合并、输入、屏幕方向 | 只引用 `core` |
| `src/world` | 景物的样子：河道、地形、草木、房子、人和动物的模型 | `core`、`world` |
| `src/game` | 会发生的事：天气、时辰、行为、界面、联网、存档 | 都可以 |
| `src/audio` | 声音。`pack/` 是录音，`audio.js` 是混音与空间 | 不引用别处 |
| `server` | 竹筒琴声与在线船只的小服务（Python + SQLite） | — |
| `site` | 介绍网页，由 `site/build.mjs` 生成 | — |

## 一帧里的顺序

`game.step(dt)`：触碰 → 船（`world/boat`）→ 天气时辰（`env`、`almanac`、`weather`）→ 沿途的事（`journey`、`wild`、`beasts`、`fowl`、`years`、`wonder`、`chime`、`cave`）→ 灯与光点 → 镜头 → 声音 → 界面。

`engine.render()`：影子与倒影隔帧轮流画 → 主画面 → 泛光、接触影、墨线、调色。

## 几个关键的做法

- **河是一个圈**：`world/river.js` 里 `s` 是沿河位置（0–2760 米；1980–2340 是后来插进去的沙漠，`old(s)` 换回加长前的位置，旧存档由 `Game.longer()` 挪一次），`z` 一直向前。`cx`、`hw`、`way`、`height` 给出河心、半宽、航线和地面高度。
- **分段加载**：`world/stream.js` 把河切成 60 米一段，走近才造、走远就拆。`build` 是生成器，每做一小块就 `yield`，一帧只花几毫秒。
- **远近两档**：草木有近档和远档；大件另有简模（`leanBy`），给远处、倒影和影子用。
- **分遍裁剪**：`Stream.pass(kind)` 决定影子、倒影、主画面各画什么。相机图层：0 都画；1 不投影子；3 只进主画面；4 只进倒影和影子。
- **材质变体**：`variant(材质, '名字')` 打开着色器里的一段，不另写一份材质。`USE_INSTANCING` 只在顶点着色器里有，片元里不能拿它判断。
- **统一的参数**：所有着色器共用 `core/glsl.js` 里的 `G`（风、雾、雪、光、船的轨迹）。
- **自动流畅**：`engine.adapt` 掉出 60 帧时逐档减负，长久流畅再加回来。

## 往哪里加

- 新景物：模型写在 `world/`，在 `stream.js` 或相应的 `game/` 模块里决定出现在哪一段。
- 新动物：走兽用 `world/rig.js` 的骨架，行为写进 `game/beasts.js`；船上的猫自成一套：`world/catbody.js` 管身形、毛色和姿态，`world/cat.js` 管它想做什么、往哪儿去；水鸟看 `game/fowl.js`；有歇脚处的大鸟是 `game/pelican.js`（歇、下水、来回飞；姿势是一组数，靠过去不跳），身形在 `world/pelican.js`，沿河木桩台的位置也在那里（`ROOST`）；船头的鸬鹚 `game/cormorant.js` 接着它写，只换姿势、动作和潜水，身形在 `world/cormorant.js`；成群的飞鸟用 `world/life.js` 的 `Birds`，燕子见 `world/swallow.js`。
- 新的随机效果：可重复的（布景）用 `rng(种子)`，随手的用 `util.js` 的 `R`、`rr`、`pick`。

## 检查

```bash
node scripts/tidy.mjs               # 找没用的导入和变量，加 --fix 动手删
node tests/tri.mjs 1420             # 影子、倒影、主画面各画多少面
node tests/duel.mjs <旧网页> 1420   # 新旧两版同一处的耗时
```
- 途中造景不许一顿：重的模型写成生成器（`function*`，中途 `yield`），人物和动物的身架放进 `stream.first` 趁空闲帧先备。改完用 `tests/stall.mjs` 按真玩的限额走一整圈看有没有长帧，`tests/chunks.mjs` 查是哪一步太久。注意 `?manual` 会把每帧造景限额放宽到 30 毫秒，量顿挫时别用它的默认值。

## 途中为什么不顿

- 标题画面停着的时候，`Stream.warm` 从眼前往下游把各段造一遍，只留缓存；`Engine.prime` 把每种着色程序在看不见的小图上先画一次（编好不等于备好，头一回拿去画时驱动还要停几十到两百多毫秒），并把程序留住，不随景物拆走。
- 走近才造的（窗影、落花、大雪山、溶洞）排在 `Game.soon` / `Game.early`。以后新加这类东西，也要挂到这里。
- 用 `node tests/late.mjs <s> <米> <标题停几帧>` 查有没有“用到时才备”的；它每次都绕开显卡的磁盘缓存，等于新玩家头一回打开。长帧是谁造成的用 `tests/longframe.mjs`。

## 背景琴曲

- `audio/qu.js`：`QU` 是各段河的谱，写法见文件开头（音级/拍数/指法），换调不用改谱；`Qu.tick` 一句一句排，一句弹完才换调，玩的人弹琴时让开。
- 改完用 `QU=mist,lotus node tests/music.mjs 70` 离线录成 `tests/out/mu_*.wav` 来听；`S="900:fair" node tests/music.mjs 24` 量那一处风、水、琴各自多响。
