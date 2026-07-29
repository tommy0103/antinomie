# 自己写一门编程语言：参考资料清单

面向的问题：从「能跑通一个玩具解释器」走到「知道真实的编译器/运行时在做什么」，
中间那条路上哪些东西是绕不开的、哪些是看起来重要但可以先跳过的。

清单按**动手时的实际卡点**排序，不是按学科体系。每条给出：为什么绕不开 / 读什么 / 带走什么。

> 这是本项目的内置样例文档，用来演示阅读器本身。内容真实可用，但不必当成权威书单。

---

## 阅读顺序建议

如果时间有限，按这个顺序，前四项是地基：

| 顺序 | 主题 | 时间 | 关掉哪个问题 |
|---|---|---|---|
| 1 | 先写一个能跑的解释器 | 2–3 天 | 建立全局图景，避免纸上谈兵 |
| 2 | Pratt 解析 | 2–3 h | 表达式优先级，一次学会终身受用 |
| 3 | 字节码虚拟机 | 1–2 天 | 从树遍历走到真正的执行引擎 |
| 4 | 垃圾回收 | 1–2 天 | 内存从哪来、到哪去 |
| 5 | 类型系统入门 | 3–5 天 | 静态检查的词汇表 |
| 6 | SSA 与优化 | 1 周 | 现代编译器中端的通用语 |
| 7 | 寄存器分配 | 半天 | 后端最经典的那个 NP 难问题 |
| 8 | 内联缓存 | 半天 | 动态语言为什么能快 |
| 9 | JIT | 1 周 | 两条主流路线的取舍 |
| 10 | 其余按需 | | |

---

## 一、先写一个能跑的解释器 ★最重要

**为什么绕不开**

这个领域最大的陷阱是先读理论。类型规则、SSA、逃逸分析，单看每一条都能看懂，
但没有一个具体的实现挂靠，它们会在一周内全部蒸发。

先花两三天写一个能算 `1 + 2 * 3`、能定义函数、能递归的玩具语言。
之后再读任何东西，你都有地方安放它。

**读什么**

- **Robert Nystrom, _Crafting Interpreters_** — <https://craftinginterpreters.com/>
  **全清单里唯一一本必读。** 免费全文在线。前半本写一个树遍历解释器（Java），
  后半本从零写一个字节码虚拟机（C），含自己的 GC 和哈希表。
  它的稀有之处在于：每一行代码都在书里，没有「此处略去」。
- **Thorsten Ball, _Writing an Interpreter in Go_ / _Writing a Compiler in Go_**
  比上面轻，两三天能读完一本。Go 写的，工程感强，适合先建立信心。
- **Abelson & Sussman, _Structure and Interpretation of Computer Programs_**（SICP）
  只需要第 4 章「元语言抽象」——用语言自己实现自己，这个视角一旦建立就回不去了。

**带走什么**

1. 一个你自己写的、能跑的解释器（这是后面所有阅读的挂靠点）
2. 「语言实现」被拆成的那几个阶段：扫描 → 解析 → 分析 → 执行
3. 树遍历解释器慢在哪，为什么迟早要换掉它

---

## 二、词法与语法分析 ★

**为什么绕不开**

不是因为解析很难——恰恰相反，解析是整条链路上最成熟、最不该自己发明的一段。
读它是为了**知道该用哪个现成方案，以及什么时候可以不用**。

**读什么**

- **Aho, Lam, Sethi, Ullman, _Compilers: Principles, Techniques, and Tools_**（龙书，第 2 版）
  第 3、4 章。经典，但**不建议通读**——它的前端篇幅远超今天的实际需要。
- **Terence Parr, _The Definitive ANTLR 4 Reference_** / _Language Implementation Patterns_
  后一本更有用：把解析、树构造、符号表、代码生成整理成一组可复用的模式。
- **Bryan Ford (2004), "Parsing Expression Grammars: A Recognition-Based Syntactic Foundation"**, POPL
  PEG 的奠基文献。与 CFG 的关键差别是**有序选择**——歧义被定义掉了而不是被检测出来。
- **Warth, Douglass, Millstein (2008), "Packrat Parsers Can Support Left Recursion"**, PEPM
  PEG 最著名的那个坑以及它的解法。
- **Might, Darais, Spiewak (2011), "Parsing with Derivatives: A Functional Pearl"**, ICFP
  选读。一个极其优雅但性能需要小心处理的思路。

**带走什么**

1. 手写递归下降 vs 生成器，各自什么时候合适
2. PEG 的有序选择消解歧义的代价：某些语法你写不出来
3. **别在解析上花超过一周**——它不是你的语言的价值所在

---

## 三、Pratt 解析与表达式优先级 ★

**为什么绕不开**

「为什么 `a + b * c` 会正确结合」是每个人的第一个真正的卡点。
自底向上的表格方法能解决它，但你会看不懂表；Pratt 解析能解决它，而且你能看懂。

**读什么**

- **Vaughan Pratt (1973), "Top Down Operator Precedence"**, POPL
  原始文献，很短。核心只有一个概念：每个 token 带一个绑定力（binding power）。
- **Douglas Crockford, "Top Down Operator Precedence"** — 把 Pratt 的想法用 JavaScript 重讲一遍，更好读。
- **Robert Nystrom, "Pratt Parsers: Expression Parsing Made Easy"** — 博客文章，半小时。
- **Aleksey Kladov (matklad), "Simple but Powerful Pratt Parsing"** — 用 Rust 讲，把绑定力的左右不对称讲得最清楚。

**带走什么**

一个可以直接抄进任何语言的表达式解析器骨架，以及**左右绑定力不对称**这个技巧——
它同时处理了结合性、前缀、后缀和三元运算符。

骨架小到可以整段背下来：

```rust
fn expr(p: &mut Parser, min_bp: u8) -> Expr {
    let mut lhs = match p.next() {
        Token::Num(n) => Expr::Num(n),
        Token::Op('-') => {                       // 前缀
            let ((), r_bp) = prefix_bp('-');
            Expr::Neg(Box::new(expr(p, r_bp)))
        }
        t => panic!("bad token: {t:?}"),
    };

    loop {
        let op = match p.peek() {
            Token::Eof => break,
            Token::Op(c) => c,
            t => panic!("bad token: {t:?}"),
        };
        let (l_bp, r_bp) = infix_bp(op);
        if l_bp < min_bp { break }               // 左绑定力不够，交还给上一层
        p.next();
        let rhs = expr(p, r_bp);                 // 右绑定力决定右侧能吃多远
        lhs = Expr::Bin(op, Box::new(lhs), Box::new(rhs));
    }
    lhs
}

// 左右不对称就是结合性：(1, 2) 左结合，(2, 1) 右结合
fn infix_bp(op: char) -> (u8, u8) {
    match op {
        '+' | '-' => (1, 2),
        '*' | '/' => (3, 4),
        '^'       => (6, 5),   // 右结合
        _ => panic!("bad op"),
    }
}
```

---

## 四、抽象语法树与中间表示

**为什么绕不开**

新手容易在 AST 上停太久。真实的编译器很快就会把 AST 降级成更适合分析的形式，
而选择哪种 IR 决定了你之后能做什么优化。

**读什么**

- **Andrew Appel, _Modern Compiler Implementation in ML_**（也有 Java / C 版本）
  比龙书现代，中后端的比重也更合理。ML 版最好读，因为代数数据类型让 IR 的定义一目了然。
- **Cooper & Torczon, _Engineering a Compiler_** — 作为龙书的替代品，工程视角更强。
- **Chris Lattner & Vikram Adve (2004), "LLVM: A Compilation Framework for Lifelong Program Analysis & Transformation"**, CGO
  读设计动机那部分即可。看一个工业级 IR 是怎么被设计出来的。
- **MLIR 的设计文档** — <https://mlir.llvm.org/>
  选读。「多层 IR」这个想法本身值得知道，即使你用不上。

**带走什么**

1. AST → 高层 IR → 低层 IR 的降级链条，以及每一层适合做什么优化
2. 三地址码、CPS、SSA 三种常见形态的取舍
3. IR 设计里最容易被低估的一条：**它必须容易被打印和检查**，否则你会调试到崩溃

---

## 五、类型系统入门 ★

**为什么绕不开**

即使你要做的是动态语言，类型系统的词汇表也是这个领域的通用语。
不掌握它，你读不懂一半的论文，也没法准确描述自己语言的语义。

**读什么**

- **Benjamin Pierce, _Types and Programming Languages_**（TAPL），MIT Press, 2002
  **不用通读。** 第 1–3 章建立词汇，第 8–11 章（简单类型 λ 演算及其扩展）是核心，
  第 15 章子类型、第 22 章类型重建按需。
- **Benjamin Pierce (ed.), _Advanced Topics in Types and Programming Languages_**, 2005
  续集，按需查阅，不要顺读。
- **Shriram Krishnamurthi, _Programming Languages: Application and Interpretation_**（PLAI）
  免费全文。把类型检查器当成一个程序来写，比 TAPL 更动手。
- **Dunfield & Krishnaswami (2021), "Bidirectional Typing"**, ACM Computing Surveys
  check / infer 的二分。**关键经验教训：推断能力越强，错误信息越难懂。**
  这条对语言设计的影响远超它的技术含量。
- **Philip Wadler (2015), "Propositions as Types"**, CACM
  不教你实现任何东西，但会改变你看待类型的方式。短，值得读。

**带走什么**

1. 一句话版本：**类型是故意不完备的抽象，它约束但不指定**
2. 类型规则的读法（那些横线上下的记号）
3. 表达力与错误信息可读性之间的根本张力

---

## 六、类型推导：Hindley–Milner

**为什么绕不开**

「不写类型标注也能全程静态检查」这件事是怎么做到的。
即使你的语言需要标注，HM 的合一（unification）机制也会在别处反复出现。

**读什么**

- **Robin Milner (1978), "A Theory of Type Polymorphism in Programming"**, JCSS
- **Damas & Milner (1982), "Principal Type-Schemes for Functional Programs"**, POPL
  算法 W 的原始描述。两篇加起来不到三十页。
- **Martin Grabmüller, "Algorithm W Step by Step"** — 用 Haskell 一步步实现，最好的入门材料。
- **Oleg Kiselyov, "Efficient and Insightful Generalization"** — 选读。讲 level-based generalization，
  也就是真实编译器里怎么让 HM 跑得快。

**带走什么**

1. 合一算法本身（它会在模式匹配、宏展开、约束求解里反复出现）
2. let-多态与它的代价
3. 为什么加了子类型或高阶多态之后，完全推导就不再可判定——这是设计取舍不是技术缺陷

---

## 七、闭包、环境与作用域

**为什么绕不开**

第一个让玩具解释器变成真正实现的坎。「函数捕获了什么」这个问题一旦答错，
后面所有东西都是错的。

**读什么**

- **Friedman & Wand, _Essentials of Programming Languages_**（EOPL）
  环境、闭包、延续三件套的最系统讲法。
- **Simon Peyton Jones, _The Implementation of Functional Programming Languages_**（1987）
  免费。图归约、惰性求值、thunk 的经典处理。
- **Peyton Jones & Lester, _Implementing Functional Languages: A Tutorial_**（1992）
  上一本的动手版。
- **Nystrom, _Crafting Interpreters_ 第 25 章「Closures」** — upvalue 的工程实现，
  讲清楚了「栈上的变量被闭包捕获后怎么办」这个所有人都会撞到的问题。

**带走什么**

1. 环境的三种实现（链表 / 扁平化 / upvalue）及各自代价
2. 变量解析可以在编译期完成——运行时的名字查找是纯粹的浪费
3. 逃逸分析的最朴素形态其实就在这里

---

## 八、垃圾回收 ★

**为什么绕不开**

内存管理是运行时里唯一一个「不做就什么都跑不起来」的部分，
也是最容易被拖到最后、然后发现要重写一切的部分。

**读什么**

- **Jones, Hosking, Moss, _The Garbage Collection Handbook_**（第 2 版）
  **这个主题的唯一权威。** 不用通读，前六章覆盖了标记清扫、标记整理、复制、引用计数。
- **Paul Wilson (1992), "Uniprocessor Garbage Collection Techniques"**, IWMM
  免费。综述性质，先读这篇建立地图，再决定深入哪一种。
- **C. J. Cheney (1970), "A Nonrecursive List Compacting Algorithm"**, CACM
  两页纸的半空间复制算法。优雅到今天仍在被直接使用。
- **Bacon, Cheng, Rajan (2004), "A Unified Theory of Garbage Collection"**, OOPSLA
  **最值得读的一篇。** 论点是追踪式与引用计数是同一件事的两个极端，
  所有实用 GC 都是二者的混合。读完你会停止问「哪种更好」。
- **Nystrom, _Crafting Interpreters_ 第 26 章** — 一个能跑的标记清扫 GC，含三色不变式的实现细节。

**带走什么**

1. 三色标记不变式，以及写屏障为什么必须存在
2. 分代假设是**经验观察**不是定理——它在某些负载上不成立
3. GC 与语言设计的耦合：能不能移动对象，决定了你的 FFI 长什么样

---

## 九、字节码虚拟机与解释器分派

**为什么绕不开**

树遍历解释器慢 10–50 倍，而且慢的原因不明显。理解分派开销是性能直觉的起点。

**读什么**

- **James Bell (1973), "Threaded Code"**, CACM — 两页，直接跳转线索化的起源。
- **Ertl & Gregg (2003), "The Structure and Performance of Efficient Interpreters"**, JILP
  测出分支预测失败在解释器开销里占多大比例。**这篇是「为什么要做 threaded code」的实证依据。**
- **Nystrom, _Crafting Interpreters_ 第 14–24 章** — 一个完整的栈式字节码 VM。
- **CPython 的 `ceval.c`** — 选读，但值得扫一眼真实世界的解释器主循环长什么样。

**带走什么**

1. switch 分派 / threaded code / computed goto 的性能差异及其来源
2. 栈式 vs 寄存器式字节码的取舍（Lua 5 的选择及其理由）
3. 指令编码对 I-cache 的影响——这是玩具与真实实现的第一个分水岭

---

## 十、内联缓存与自适应优化

**为什么绕不开**

「动态语言必然慢」是个被证伪了三十多年的说法。这一节讲它是怎么被证伪的。

**读什么**

- **Deutsch & Schiffman (1984), "Efficient Implementation of the Smalltalk-80 System"**, POPL
  内联缓存的起源。核心想法一句话能说完：**调用点的接收者类型在实践中高度稳定。**
- **Hölzle, Chambers, Ungar (1991), "Optimizing Dynamically-Typed Object-Oriented Languages With Polymorphic Inline Caches"**, ECOOP
  单态 → 多态缓存，以及它如何同时成为一个类型反馈来源。
- **Ungar & Smith (1987), "Self: The Power of Simplicity"**, OOPSLA
  Self 项目的宣言。今天 JavaScript 引擎里的大部分技术都能追溯到这里。
- **V8 的 hidden class / shape 相关文档与博客** — 上面那些想法的当代工业形态。

**带走什么**

1. 内联缓存不只是缓存，它同时是**运行时类型信息的采集器**——这才是它的真正价值
2. 单态、多态、超多态三种状态及其退化路径
3. 「优化的前提是先测量」在语言实现里的具体形态

---

## 十一、SSA 与优化 pass

**为什么绕不开**

SSA 是现代编译器中端的通用语。不懂它，你读不了 LLVM、读不了任何一篇近三十年的优化论文。

**读什么**

- **Cytron, Ferrante, Rosen, Wegman, Zadeck (1991), "Efficiently Computing Static Single Assignment Form and the Control Dependence Graph"**, TOPLAS
  原始文献，支配边界那套算法的出处。
- **Braun, Buchwald, Hack, Leißa, Mallon, Zwinkau (2013), "Simple and Efficient Construction of Static Single Assignment Form"**, CC
  **强烈推荐先读这篇。** 不需要支配树，边解析边构造 SSA，实现量小一个数量级。
  如果你要在自己的编译器里落地 SSA，读这一篇就够了。
- **Andrew Appel (1998), "SSA is Functional Programming"**, ACM SIGPLAN Notices
  三页纸，指出 SSA 与 CPS/ANF 本质同构。读完会省掉你很多困惑。
- **Steven Muchnick, _Advanced Compiler Design and Implementation_**（1997）
  优化 pass 的百科全书。当字典查，不要顺读。

**带走什么**

1. φ 函数是什么、为什么它不是一条真实指令
2. 支配关系与支配边界（顺便：这套图论在别处也很有用）
3. **SSA 让「这个值从哪来」变成 O(1) 查询**——这是所有数据流优化的基础

同一段代码在两种形态下的样子，看一眼就懂 φ 在解决什么：

```llvm
; 普通形式：x 被赋值两次，"这里的 x 是哪个"需要做数据流分析
if (c) { x = 1 } else { x = 2 }
print(x)

; SSA：每个名字只被赋值一次，汇合点用 φ 显式记下来源
bb0: br i1 %c, label %bb1, label %bb2
bb1: %x.1 = add i32 0, 1
     br label %bb3
bb2: %x.2 = add i32 0, 2
     br label %bb3
bb3: %x.3 = phi i32 [ %x.1, %bb1 ], [ %x.2, %bb2 ]
     call void @print(i32 %x.3)
```

---

## 十二、寄存器分配

**为什么绕不开**

后端最经典的问题，而且是少数几个「理论上很难、实践上有公认好解法」的例子。

**读什么**

- **Gregory Chaitin (1982), "Register Allocation and Spilling via Graph Coloring"**, SIGPLAN
  把寄存器分配归约成图着色。这个映射本身就值得看一遍。
- **Poletto & Sarkar (1999), "Linear Scan Register Allocation"**, TOPLAS
  **JIT 场景的实际标准。** 放弃最优解换编译速度——这个取舍思路比算法本身更值得带走。
- **Hack & Goos (2006), "Register Allocation for Programs in SSA Form"**
  SSA 形式下干涉图是弦图，因而可以在多项式时间内最优着色。一个漂亮的结论。

**带走什么**

1. 溢出（spilling）才是真正的成本中心，着色反而是次要的
2. 编译时间 vs 代码质量的取舍在 JIT 与 AOT 下答案完全不同
3. 调用约定与 ABI 会污染这一层的所有设计

---

## 十三、JIT：追踪式与方法式

**为什么绕不开**

如果你的语言要快，迟早要面对这个选择，而两条路线的工程代价差异极大。

**读什么**

- **Bolz, Cuni, Fijalkowski, Rigo (2009), "Tracing the Meta-Level: PyPy's Tracing JIT Compiler"**, ICOOOLPS
  追踪式 JIT 的代表作，而且是**元追踪**——你写解释器，它生成 JIT。
- **Würthinger et al. (2013), "One VM to Rule Them All"**, Onward!
  Truffle/Graal 的路线：写一个自优化的 AST 解释器，由框架做部分求值。
- **Yasuhiro Matsumoto / JVM HotSpot 的分层编译文档** — 方法式 JIT 的工业形态。
- **Bala, Duesterwald, Banerjia (2000), "Dynamo: A Transparent Dynamic Optimization System"**, PLDI
  追踪思想的起源，而且是在二进制层面做的。

**带走什么**

1. 追踪式擅长热循环、怕控制流分散；方法式相反
2. **去优化（deoptimization）是这两条路线共同的真正难点**，不是编译本身
3. 预热时间是个真实的产品问题，不只是 benchmark 数字

---

## 十四、内存安全与所有权

选读。除非你的语言明确要做无 GC 的内存安全，否则可以先跳过。

- **Tofte & Talpin (1997), "Region-Based Memory Management"**, Information and Computation
  区域推断——所有权思想的学术源头之一。
- **Grossman, Morrisett, Jim, Hicks, Wang, Cheney (2002), "Region-Based Memory Management in Cyclone"**, PLDI
  把区域放进一个类 C 语言里的真实尝试，以及它遇到的人机工程问题。
- **Jung, Jourdan, Krebbers, Dreyer (2018), "RustBelt: Securing the Foundations of the Rust Programming Language"**, POPL
  Rust 类型系统的形式化基础。硬，但它证明了「所有权可以被严格论证」。

---

## 十五、语言设计的品味

**为什么绕不开**

前面十四节讲的都是怎么把语言**实现**出来。这一节讲怎么决定它**该长什么样**——
而后者才是失败的主要原因。

**读什么**

- **Guy Steele (1998), "Growing a Language"**, OOPSLA 主题演讲
  演讲本身是一个精妙的表演：他只用单音节词开场，然后在演讲中逐步「定义」新词。
  论点是语言应该被设计成可生长的，而不是一次性完备的。
- **Tony Hoare (1980), "The Emperor's Old Clothes"**, 图灵奖演讲
  「有两种构造软件设计的方法……」那句话的出处。关于删掉功能的勇气。
- **Richard Gabriel, "The Rise of Worse Is Better"**
  简单性、正确性、一致性、完整性四者的排序之争。理解真实世界采纳曲线的必读。
- **Dennis Ritchie (1993), "The Development of the C Language"**, HOPL II
  以及 HOPL 系列的其他论文——语言设计者事后复盘自己的取舍，是这个领域最好的材料之一。

**带走什么**

一条会直接影响你每个设计决定的追问：
**这个特性如果三年后被证明是错的，我能把它删掉吗？**
答不上来的特性，就是你未来的技术债。

---

## 我认为被高估的（知道就好，别投入）

| 主题 | 为什么跳过 |
|---|---|
| **LR / LALR 分析表的手工构造** | 概念要懂，但手推项目集规范族在今天没有实际收益。用生成器或手写递归下降 |
| **Attribute grammar** | 优雅，但工业界几乎没有活的实现，学了没有落脚点 |
| **形式语义（操作/指称/公理）的完整训练** | 除非做验证，否则读懂记号即可，不需要会写 |
| **自己实现正则引擎** | 有趣但与语言实现主线无关，属于独立的兔子洞 |
| **过早关注 JIT** | 在你的解释器还没被 profile 过之前谈 JIT，一定是在优化错误的东西 |

---

## 如果只挑三样

1. **_Crafting Interpreters_ 通读并跟着写完** —— 一本顶十本，而且它是免费的
2. **Braun et al. (2013) 的简易 SSA 构造** —— 用最小代价拿到现代中端的入场券
3. **Bacon–Cheng–Rajan 的 GC 统一理论 + Steele 的 "Growing a Language"** —— 一个技术视角，一个设计视角

---

## 附：读的时候随手记的两张表

建议边读边维护这两份文档，它们比笔记有用得多。

**表 A — 我的语言的取舍表**：每读到一个设计决定，记下「我的语言选哪边、为什么」。
静态还是动态、GC 还是所有权、表达式导向还是语句导向——写下来才会发现自相矛盾的地方。

**表 B — 删除候选表**：每加一个语言特性，同时记一行「它在什么条件下应该被删掉」。
答不上来的那些，就是三年后你想推倒重来的原因。
