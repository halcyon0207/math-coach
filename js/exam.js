/*
 * 期末综合卷 —— 按真实试卷的结构组一套 100 分的卷子。
 *
 * 为什么不复用 buildSession：
 *   buildSession 是**学习逻辑** —— 薄弱优先、到期优先、没练过的先露面。
 *   期末复习要的是**覆盖逻辑** —— 每个单元都得考到，不能因为孩子某单元掌握度高就不出。
 *   拿学习逻辑去组期末卷，出来的会是"专挑你不会的"，跟真实考试完全不像。
 *   所以这两套必须分开：这一层只管"卷子长什么样"，挑模板按卷面结构来，不看掌握度。
 *
 * 三件事是刻意定的：
 *   1. 题型结构照真实卷（填空 / 判断 / 选择 / 计算 / 解决问题），分值合计 100。
 *   2. 同一套卷子的**题型是固定的，数字是随机的** —— 反复做同一套卷能对比，
 *      但背不下答案（这也是项目里"同一个题型 ≠ 同一道题"那条规矩）。
 *   3. 不看掌握度、不看解锁档位 —— 卷子该是什么样就是什么样。
 *      日常练习的档位门禁是给"学"用的，考试没有门禁。
 *
 * 错的题照样进日常掌握度和间隔复习（走 app.js 的 finishQuestion → applyResult），
 * 期末复习错的题本来就该回炉，不进的话这些错题就漏掉了。
 *
 * 画角、量一量、画统计图这类**动手操作题做不了**：网页判不了孩子画的东西，
 * 硬凑只会产生一堆没有诊断价值的题。所以"画一画"那一档换成了能判分的读图/读刻度题。
 */
(function (root, factory) {
  var deps = typeof module !== 'undefined' && module.exports
    ? { Knowledge: require('./knowledge.js'), Templates: require('./templates.js'), Engine: require('./engine.js') }
    : { Knowledge: root.Knowledge, Templates: root.Templates, Engine: root.Engine };
  var mod = factory(deps.Knowledge, deps.Templates, deps.Engine);
  if (typeof module !== 'undefined' && module.exports) module.exports = mod;
  else root.Exam = mod;
})(typeof self !== 'undefined' ? self : this, function (Knowledge, Templates, Engine) {
  'use strict';

  /* ============================== 大题 ============================== */
  // 真实卷的五大题。分值是照《第八单元测试卷 期末综合检测》定的，合计 100。
  var SECTIONS = {
    fill:   { key: 'fill',   name: '一、填空',   tip: '概念、公式、单位、读作写作' },
    judge:  { key: 'judge',  name: '二、判断',   tip: '对的在括号里打√，错的打×' },
    choice: { key: 'choice', name: '三、选择',   tip: '把正确答案的字母填在括号里' },
    calc:   { key: 'calc',   name: '四、计算',   tip: '口算直接写，竖式要列式' },
    apply:  { key: 'apply',  name: '五、解决问题', tip: '先想清楚用哪个关系式，再动笔' }
  };

  /* ============================== 三套卷 ============================== */
  // 每套卷的 slot 写死模板 id：卷子结构固定、能反复对比；数字由 rng 现场生成。
  // 覆盖全册 8 个领域 + 综合实践（节约一粒米），每套都全考到 —— 这是"综合"两个字的意思。
  //
  // 配比（按题数）：数与运算 ~40% / 数量关系 ~20% / 图形 ~25% / 统计与编码 ~15%，
  // 和真实卷的分数分布对齐。
  //
  // **判断题为什么只有 2 道**：现有模板里真正的"对/错两选项"只有两个
  //（T-0404-G 积末尾 0 的个数、T-0403-D 十位乘出来的表示几个十）。
  // 平行垂直、角的类型那几个虽然名字里带"判断"，其实是三选一，属于选择题 ——
  // 硬塞进"二、判断"会让大题名和题目形态对不上。
  // 概念型判断题（周长与面积比较、周长相等面积不一定相等……）在第二批补，
  // 补完这里再扩到 5 道。
  var PAPERS = [
    {
      id: 'P1',
      name: '卷一 · 摸底',
      sub: '全是基础题，先看看哪儿漏了',
      minutes: 60,
      slots: [
        // ---- 一、填空 10 题 × 2 分 = 20 ----
        { sec: 'fill', score: 2, tpl: 'T-0105-A' },   // 整万数改写成"万"
        { sec: 'fill', score: 2, tpl: 'T-0106-E' },   // 省略万位后面的尾数
        { sec: 'fill', score: 2, tpl: 'T-0202-A' },   // 给度数判断角的类型
        { sec: 'fill', score: 2, tpl: 'T-0204-F' },   // 平角是几个直角
        { sec: 'fill', score: 2, tpl: 'T-0405-A' },   // 一个乘数乘几，积跟着乘几
        { sec: 'fill', score: 2, tpl: 'T-0501-A' },   // 单价 × 数量
        { sec: 'fill', score: 2, tpl: 'T-0502-A' },   // 速度 × 时间
        { sec: 'fill', score: 2, tpl: 'T-0601-A' },   // 长方形面积（口算）
        { sec: 'fill', score: 2, tpl: 'T-0901-A' },   // 质量单位：千克换克（新）
        { sec: 'fill', score: 2, tpl: 'T-0701-A' },   // 读条形图：某一项是多少
        // ---- 二、判断 4 题 × 2 分 = 8（真·对错两选项）----
        { sec: 'judge', score: 2, tpl: 'T-0108-B' },  // 数位与计数单位（新）
        { sec: 'judge', score: 2, tpl: 'T-0403-D' },  // 十位乘出来的表示几个十
        { sec: 'judge', score: 2, tpl: 'T-0606-A' },  // 周长与面积比较
        { sec: 'judge', score: 2, tpl: 'T-0606-B' },  // 周长相等面积不等
        // ---- 三、选择 8 题 × 3 分 = 24 ----
        { sec: 'choice', score: 3, tpl: 'T-0103-D' }, // 读作要读几个零
        { sec: 'choice', score: 3, tpl: 'T-0106-H' }, // 改写还是求近似数
        { sec: 'choice', score: 3, tpl: 'T-0608-A' }, // 面积单位漏平方（新）
        { sec: 'choice', score: 3, tpl: 'T-0301-A' }, // 判断是否互相垂直
        { sec: 'choice', score: 3, tpl: 'T-0204-E' }, // 三角尺能拼出的角一次找全
        { sec: 'choice', score: 3, tpl: 'T-0404-H' }, // 积是几位数
        { sec: 'choice', score: 3, tpl: 'T-0408-D' }, // 估算：钱够不够，往大估（新）
        { sec: 'choice', score: 3, tpl: 'T-0801-D' }, // 身份证综合读码
        // ---- 四、计算 10 题 = 18 分（口算 6×1 + 竖式 4×3）----
        { sec: 'calc', score: 1, tpl: 'T-0401-A' },
        { sec: 'calc', score: 1, tpl: 'T-0401-C' },
        { sec: 'calc', score: 1, tpl: 'T-0401-D' },
        { sec: 'calc', score: 1, tpl: 'T-0403-C' },
        { sec: 'calc', score: 1, tpl: 'T-0404-A' },
        { sec: 'calc', score: 1, tpl: 'T-0406-E' },
        { sec: 'calc', score: 3, tpl: 'T-0403-A' },
        { sec: 'calc', score: 3, tpl: 'T-0404-B' },
        { sec: 'calc', score: 3, tpl: 'T-0404-C' },
        { sec: 'calc', score: 3, tpl: 'T-0404-D' },
        // ---- 五、解决问题 5 题 × 6 分 = 30 ----
        { sec: 'apply', score: 6, tpl: 'T-0501-B' },  // 求总价（笔算）
        { sec: 'apply', score: 6, tpl: 'T-0502-B' },  // 求速度
        { sec: 'apply', score: 6, tpl: 'T-0503-A' },  // 归一
        { sec: 'apply', score: 6, tpl: 'T-0607-A' },  // 组合图形：菜地挖水池（新）
        { sec: 'apply', score: 6, tpl: 'T-0701-D' }   // 读图：一共多少
      ]
    },
    {
      id: 'P2',
      name: '卷二 · 巩固',
      sub: '基础 + 巩固档，练熟了再往上走',
      minutes: 70,
      slots: [
        // ---- 一、填空 10 题 × 2 分 = 20 ----
        { sec: 'fill', score: 2, tpl: 'T-0105-C' },   // 整万数改写（万位是三位数）
        { sec: 'fill', score: 2, tpl: 'T-0106-A' },   // 省略万位后面的尾数
        { sec: 'fill', score: 2, tpl: 'T-0203-A' },   // 平角分成两个角
        { sec: 'fill', score: 2, tpl: 'T-0204-A' },   // 周角/平角/直角换算
        { sec: 'fill', score: 2, tpl: 'T-0501-C' },   // 求单价
        { sec: 'fill', score: 2, tpl: 'T-0502-C' },   // 求时间
        { sec: 'fill', score: 2, tpl: 'T-0601-C' },   // 已知面积求另一条边
        { sec: 'fill', score: 2, tpl: 'T-0602-C' },   // 已知周长求正方形面积
        { sec: 'fill', score: 2, tpl: 'T-0604-A' },   // 平方米 → 平方分米
        { sec: 'fill', score: 2, tpl: 'T-0901-C' },   // 从小量推算大量：万粒大米（新）
        // ---- 二、判断 4 题 × 2 分 = 8 ----
        { sec: 'judge', score: 2, tpl: 'T-0608-B' },  // 面积单位与长度单位（新）
        { sec: 'judge', score: 2, tpl: 'T-0403-D' },
        { sec: 'judge', score: 2, tpl: 'T-0606-A' },
        { sec: 'judge', score: 2, tpl: 'T-0108-B' },  // 数位与计数单位（新）
        // ---- 三、选择 8 题 × 3 分 = 24 ----
        { sec: 'choice', score: 3, tpl: 'T-0106-J' }, // 哪个数最接近 36 万
        { sec: 'choice', score: 3, tpl: 'T-0301-B' }, // 判断是否互相垂直（易混）
        { sec: 'choice', score: 3, tpl: 'T-0202-B' }, // 看图判断角的类型
        { sec: 'choice', score: 3, tpl: 'T-0204-B' }, // 一副三角尺能拼出哪个角
        { sec: 'choice', score: 3, tpl: 'T-0404-I' }, // □ 里最小填几
        { sec: 'choice', score: 3, tpl: 'T-0408-A' }, // 估算：判断钱够不够（新）
        { sec: 'choice', score: 3, tpl: 'T-0604-F' }, // 填合适的面积单位
        { sec: 'choice', score: 3, tpl: 'T-0801-E' }, // 顺序码的含义
        // ---- 四、计算 10 题 = 18 分 ----
        { sec: 'calc', score: 1, tpl: 'T-0401-A' },
        { sec: 'calc', score: 1, tpl: 'T-0401-C' },
        { sec: 'calc', score: 1, tpl: 'T-0401-D' },
        { sec: 'calc', score: 1, tpl: 'T-0401-F' },   // 三个数连乘
        { sec: 'calc', score: 1, tpl: 'T-0403-C' },
        { sec: 'calc', score: 1, tpl: 'T-0404-A' },
        { sec: 'calc', score: 3, tpl: 'T-0403-A' },
        { sec: 'calc', score: 3, tpl: 'T-0403-B' },
        { sec: 'calc', score: 3, tpl: 'T-0404-C' },
        { sec: 'calc', score: 3, tpl: 'T-0404-D' },
        // ---- 五、解决问题 5 题 × 6 分 = 30 ----
        { sec: 'apply', score: 6, tpl: 'T-0501-D' },  // 求数量
        { sec: 'apply', score: 6, tpl: 'T-0502-D' },  // 求路程（时间要先换算）
        { sec: 'apply', score: 6, tpl: 'T-0503-B' },  // 归总
        { sec: 'apply', score: 6, tpl: 'T-0607-B' },  // 组合图形：剪去一角（新）
        { sec: 'apply', score: 6, tpl: 'T-0701-C' }   // 读图：最多比最少多多少
      ]
    },
    {
      id: 'P3',
      name: '卷三 · 验收',
      sub: '带挑战题，接近真实卷的难度',
      minutes: 80,
      slots: [
        // ---- 一、填空 10 题 × 2 分 = 20 ----
        { sec: 'fill', score: 2, tpl: 'T-0105-D' },   // 整亿数改写（亿位三位数）
        { sec: 'fill', score: 2, tpl: 'T-0106-C' },   // 省略万位（万位三位数）
        { sec: 'fill', score: 2, tpl: 'T-0203-G' },   // 钟面上的夹角
        { sec: 'fill', score: 2, tpl: 'T-0204-C' },   // 周角/平角/直角换算
        { sec: 'fill', score: 2, tpl: 'T-0501-F' },   // 带多余条件的总价题
        { sec: 'fill', score: 2, tpl: 'T-0502-C' },   // 求时间
        { sec: 'fill', score: 2, tpl: 'T-0601-E' },   // 面积单位混排
        { sec: 'fill', score: 2, tpl: 'T-0602-D' },   // 边长扩大几倍，面积扩大几倍
        { sec: 'fill', score: 2, tpl: 'T-0604-D' },   // 平方米 → 平方厘米（跨一级）
        { sec: 'fill', score: 2, tpl: 'T-0901-D' },   // 1 亿粒大米大约重多少吨（新）
        // ---- 二、判断 4 题 × 2 分 = 8 ----
        { sec: 'judge', score: 2, tpl: 'T-0108-B' },  // 数位与计数单位（新）
        { sec: 'judge', score: 2, tpl: 'T-0403-D' },
        { sec: 'judge', score: 2, tpl: 'T-0606-A' },
        { sec: 'judge', score: 2, tpl: 'T-0606-B' },
        // ---- 三、选择 8 题 × 3 分 = 24 ----
        { sec: 'choice', score: 3, tpl: 'T-0106-I' }, // 近似数与原数最多相差多少
        { sec: 'choice', score: 3, tpl: 'T-0301-G' }, // 平行线间的垂直线段处处相等
        { sec: 'choice', score: 3, tpl: 'T-0202-D' }, // 看图判断角的类型（偏难）
        { sec: 'choice', score: 3, tpl: 'T-0204-H' }, // 两个三角尺叠放
        { sec: 'choice', score: 3, tpl: 'T-0404-E' }, // 五个数字组成乘积最大的算式
        { sec: 'choice', score: 3, tpl: 'T-0408-E' }, // 估算：估大后正好够（新）
        { sec: 'choice', score: 3, tpl: 'T-0608-D' }, // 长宽单位不同求面积（新）
        { sec: 'choice', score: 3, tpl: 'T-0801-D' },
        // ---- 四、计算 10 题 = 18 分 ----
        { sec: 'calc', score: 1, tpl: 'T-0401-A' },
        { sec: 'calc', score: 1, tpl: 'T-0401-G' },   // 先凑整再连乘
        { sec: 'calc', score: 1, tpl: 'T-0401-F' },
        { sec: 'calc', score: 1, tpl: 'T-0406-E' },
        { sec: 'calc', score: 1, tpl: 'T-0403-C' },
        { sec: 'calc', score: 1, tpl: 'T-0404-A' },
        { sec: 'calc', score: 3, tpl: 'T-0403-B' },
        { sec: 'calc', score: 3, tpl: 'T-0404-C' },
        { sec: 'calc', score: 3, tpl: 'T-0404-D' },
        { sec: 'calc', score: 3, tpl: 'T-0404-K' },   // 头同尾合十
        // ---- 五、解决问题 5 题 × 6 分 = 30 ----
        { sec: 'apply', score: 6, tpl: 'T-0501-E' },  // 两种票价：老师全价、学生半价
        { sec: 'apply', score: 6, tpl: 'T-0502-F' },  // 相遇问题：求两地距离
        { sec: 'apply', score: 6, tpl: 'T-0503-D' },  // 双归一
        { sec: 'apply', score: 6, tpl: 'T-0607-C' },  // 组合图形：四角各剪去正方形（新）
        { sec: 'apply', score: 6, tpl: 'T-0701-E' }   // 读图：最多的比最少的 2 倍还多多少
      ]
    }
  ];

  function paperById(id) {
    for (var i = 0; i < PAPERS.length; i++) if (PAPERS[i].id === id) return PAPERS[i];
    return null;
  }

  // 卷面总分（照 slot 的 score 加起来）。写死 100 是为了在测试里钉住"没漏题"。
  function totalScoreOf(paper) {
    return paper.slots.reduce(function (n, s) { return n + (s.score || 0); }, 0);
  }

  function questionCountOf(paper) { return paper.slots.length; }

  // 每个大题里有几题、几分 —— 首页和卷头要显示"这份卷子长什么样"
  function outlineOf(paper) {
    var order = ['fill', 'judge', 'choice', 'calc', 'apply'];
    return order.map(function (key) {
      var mine = paper.slots.filter(function (s) { return s.sec === key; });
      if (!mine.length) return null;
      return {
        key: key,
        name: SECTIONS[key].name,
        tip: SECTIONS[key].tip,
        count: mine.length,
        score: mine.reduce(function (n, s) { return n + (s.score || 0); }, 0)
      };
    }).filter(Boolean);
  }

  /* ============================== 组卷 ============================== */
  // 和日常组卷最大的不同：这里**不挑题**，题是卷面写死的。
  // 所以没有"避开最近做过的题型"那一套 —— 同一套卷第二次做还是这些题型，
  // 变的是数字。这正是期末复习要的：能反复做同一套卷对比。
  //
  // 支架档位固定给 0（只问核心那一步）：日常练习的阶梯是给"学"用的脚手架，
  // 考试卷上不该有辅助步骤把答案拆给孩子看。要脚手架就去按单元练。
  function buildExam(state, rng, paperId) {
    var paper = paperById(paperId) || PAPERS[0];
    var byId = {};
    Templates.TEMPLATES.forEach(function (t) { byId[t.id] = t; });

    var usedQids = {};
    var secCounters = {};
    var questions = [];
    var missing = [];

    paper.slots.forEach(function (slot) {
      var tpl = byId[slot.tpl];
      if (!tpl) { missing.push(slot.tpl); return; }   // 模板被下线了：记下来，别让整份卷崩掉

      // 同一份卷里尽量不出完全相同的那一道（数字撞了）：最多重试几次
      var q = null, tries = 0;
      while (tries < 12) {
        q = Engine.buildQuestion(tpl, rng, 0);
        if (!usedQids[q.qid]) break;
        tries++;
      }
      usedQids[q.qid] = 1;

      secCounters[slot.sec] = (secCounters[slot.sec] || 0) + 1;
      q.section = slot.sec;
      q.sectionName = SECTIONS[slot.sec].name;
      q.sectionNo = secCounters[slot.sec];
      q.score = slot.score || 1;
      // 卷子上不该有"为什么给你出这道题"—— 那是日常练习的话。
      // 换成卷面位置，孩子对得上自己是在做哪一大题。
      q.reason = SECTIONS[slot.sec].name + ' · 第 ' + q.sectionNo + ' 题（' + q.score + ' 分）';
      q.slotKind = 'exam';
      questions.push(q);
    });

    return {
      id: 'S' + Date.now(),
      seed: null,
      startedAt: Date.now(),
      endedAt: null,
      questions: questions,
      cursor: 0,
      mode: 'exam',
      paperId: paper.id,
      paperName: paper.name,
      totalScore: totalScoreOf(paper),
      missing: missing
    };
  }

  // 这份卷子有没有做过、做得怎么样（给首页那三张卡显示）
  // sessions 里存的 mode 是 'exam'，卷号存在 paperId 里。
  function historyOf(sessions, paperId) {
    var mine = (sessions || []).filter(function (s) {
      return s && s.mode === 'exam' && s.paperId === paperId;
    });
    if (!mine.length) return { count: 0, best: null, lastAt: 0 };
    var best = mine.reduce(function (b, s) {
      var sc = s.score == null ? -1 : s.score;
      return (b == null || sc > (b.score == null ? -1 : b.score)) ? s : b;
    }, null);
    return {
      count: mine.length,
      best: best ? best.score : null,
      lastAt: mine[mine.length - 1].endedAt || mine[mine.length - 1].startedAt || 0
    };
  }

  // 卷面得分：按每题的分值算，答错不得分（不倒扣）。
  // 用了提示的题算对——项目里"提示不扣分"是硬规矩，不能在卷子上破。
  function scoreOf(session, results) {
    var byQid = {};
    (results || []).forEach(function (r) { byQid[r.qid] = r; });
    var got = 0, full = 0;
    var bySection = {};
    (session.questions || []).forEach(function (q) {
      var s = q.score || 1;
      full += s;
      var sec = bySection[q.section] || (bySection[q.section] = { name: q.sectionName, got: 0, full: 0, count: 0 });
      sec.full += s;
      sec.count += 1;
      var r = byQid[q.qid];
      if (r && r.isCorrect) { got += s; sec.got += s; }
    });
    return {
      got: got,
      full: full,
      bySection: Object.keys(bySection).map(function (k) { return bySection[k]; })
    };
  }

  return {
    SECTIONS: SECTIONS,
    PAPERS: PAPERS,
    paperById: paperById,
    totalScoreOf: totalScoreOf,
    questionCountOf: questionCountOf,
    outlineOf: outlineOf,
    buildExam: buildExam,
    historyOf: historyOf,
    scoreOf: scoreOf
  };
});
