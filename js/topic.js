/*
 * 复习重点专项 —— 把《复习重点》里的 5 个高频易错点揉进每一套试题，共 6 套，难度逐套加深。
 *
 * 为什么这样排：
 *   - 每套 10 题：5 个知识点各 2 题（见 TOPICS）。一套里 5 个易错点都露面，
 *     换着练，不会盯着一个点练到烦。
 *   - 6 套从「基础」到「挑战+说理」逐套加深：套与套之间平均难度递增；
 *     同一套里两种难度的题是混着排的，不按先易后难来。
 *   - 模板 id 写死（和综合卷一样：题型固定、数字由 rng 现场生成，能反复对比又背不下答案）。
 *     只有 1~2 道变体的固定说理题只放一套里，避免两套抽到同一道。
 *
 * 每题仍走日常的 finishQuestion → applyResult：做错的照样回到日常练习和间隔复习里。
 */
(function (root, factory) {
  var deps = typeof module !== 'undefined' && module.exports
    ? { Templates: require('./templates.js'), Engine: require('./engine.js') }
    : { Templates: root.Templates, Engine: root.Engine };
  var mod = factory(deps.Templates, deps.Engine);
  if (typeof module !== 'undefined' && module.exports) module.exports = mod;
  else root.Topic = mod;
})(typeof self !== 'undefined' ? self : this, function (Templates, Engine) {
  'use strict';

  // 复习重点里的 5 个易错知识点（第三批 extend.js）。每套都要各出 2 题。
  var TOPICS = [
    {
      id: 'place', kp: 'M4A-01-08',
      name: '数位与计数单位',
      sub: '“十万位”是数位，“十万”是计数单位；数字在数位上表示几个几'
    },
    {
      id: 'combo', kp: 'M4A-06-07',
      name: '组合图形面积',
      sub: '去掉一部分求剩余面积：挖水池、剪一角、四角各剪正方形'
    },
    {
      id: 'areaunit', kp: 'M4A-06-08',
      name: '面积单位',
      sub: '面积别漏“平方”；长宽单位不统一先统一；已知面积求宽'
    },
    {
      id: 'estimate', kp: 'M4A-04-08',
      name: '估算：估大还是估小',
      sub: '判断钱够不够要往大估，往大估仍够才是一定够'
    },
    {
      id: 'mass', kp: 'M4A-09-01',
      name: '质量单位与推算',
      sub: '克、千克、吨换算；100 粒大米推算到 1 万粒、1 亿粒'
    }
  ];

  // 6 套 · 每套 10 题（5 个知识点 × 2 题），整体难度逐套递增：
  //   T1 基础 → T2 基础+巩固 → T3 基础+挑战 → T4 巩固+挑战 → T5 挑战 → T6 挑战+说理
  // 同一套里不同难度的题混排，不按先易后难。
  var PAPERS = [
    {
      id: 'T1', name: '第 1 套 · 基础', sub: '五个易错点都用最基础的题型摸底', level: 0.39,
      slots: [
        'T-0108-A', 'T-0108-B',   // 数位与计数单位
        'T-0607-A', 'T-0607-B',   // 组合图形面积
        'T-0608-A', 'T-0608-B',   // 面积单位
        'T-0408-A', 'T-0408-B',   // 估算
        'T-0901-A', 'T-0901-B'    // 质量单位与推算
      ]
    },
    {
      id: 'T2', name: '第 2 套 · 基础+巩固', sub: '基础题不变，每题的第二道换成巩固变式', level: 0.44,
      slots: [
        'T-0108-A', 'T-0108-C',
        'T-0607-A', 'T-0607-E',
        'T-0608-A', 'T-0608-C',
        'T-0408-A', 'T-0408-C',
        'T-0901-A', 'T-0901-C'
      ]
    },
    {
      id: 'T3', name: '第 3 套 · 基础+挑战', sub: '基础题带着一道挑战题：检验是不是真懂', level: 0.48,
      slots: [
        'T-0108-A', 'T-0108-D',
        'T-0607-A', 'T-0607-C',
        'T-0608-A', 'T-0608-D',
        'T-0408-A', 'T-0408-D',
        'T-0901-B', 'T-0901-C'
      ]
    },
    {
      id: 'T4', name: '第 4 套 · 巩固+挑战', sub: '巩固题为主，挑战题开始占一半', level: 0.53,
      slots: [
        'T-0108-C', 'T-0108-D',
        'T-0607-E', 'T-0607-C',
        'T-0608-C', 'T-0608-D',
        'T-0408-B', 'T-0408-D',
        'T-0901-C', 'T-0901-C'
      ]
    },
    {
      id: 'T5', name: '第 5 套 · 挑战', sub: '每项两道挑战题，考的是会不会转弯', level: 0.59,
      slots: [
        'T-0108-D', 'T-0108-D',
        'T-0607-C', 'T-0607-D',
        'T-0608-D', 'T-0608-D',
        'T-0408-D', 'T-0408-D',
        'T-0901-C', 'T-0901-D'
      ]
    },
    {
      id: 'T6', name: '第 6 套 · 挑战+说理', sub: '挑战题加说理题收尾：能讲清道理才算过', level: 0.62,
      slots: [
        'T-0108-D', 'T-0108-E',
        'T-0607-D', 'T-0607-D',
        'T-0608-D', 'T-0608-E',
        'T-0408-D', 'T-0408-E',
        'T-0901-C', 'T-0901-E'
      ]
    }
  ];

  function paperById(id) {
    for (var i = 0; i < PAPERS.length; i++) if (PAPERS[i].id === id) return PAPERS[i];
    return null;
  }

  // 洗牌（题序随机，不按难度升序排）
  function shuffled(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  // 这一套有几题（现在每套都是 10 题）
  function questionCountOf(paperId) {
    var p = paperById(paperId) || PAPERS[0];
    return p.slots.length;
  }

  // 组一套：题目模板写死，数字由 rng 现场生成；不看掌握度、不看解锁档位。
  // 同一场里不出完全相同的题（数字撞了的会重试）；题序打乱，不按先易后难排。
  function buildTopic(state, rng, paperId) {
    var paper = paperById(paperId) || PAPERS[0];
    var byId = {};
    Templates.TEMPLATES.forEach(function (t) { byId[t.id] = t; });

    var usedQids = {};
    var questions = [];
    var missing = [];

    paper.slots.forEach(function (tplId) {
      var tpl = byId[tplId];
      if (!tpl) { missing.push(tplId); return; }

      var q = null, tries = 0;
      while (tries < 20) {
        q = Engine.buildQuestion(tpl, rng, 0);
        if (!usedQids[q.qid]) break;
        tries++;
      }
      usedQids[q.qid] = 1;
      q.slotKind = 'topic';
      q.reason = '复习重点 · ' + paper.name;
      questions.push(q);
    });

    shuffled(questions, rng);

    return {
      id: 'S' + Date.now(),
      seed: null,
      startedAt: Date.now(),
      endedAt: null,
      questions: questions,
      cursor: 0,
      mode: 'topic',
      topicId: paper.id,
      topicName: paper.name,
      missing: missing
    };
  }

  // 这一套做过几次、最近一次对了几道（给首页那几行显示）
  function historyOf(sessions, paperId) {
    var mine = (sessions || []).filter(function (s) {
      return s && s.mode === 'topic' && s.topicId === paperId;
    });
    if (!mine.length) return { count: 0, lastAt: 0, lastCorrect: 0, lastTotal: 0 };
    var last = mine[mine.length - 1];
    return {
      count: mine.length,
      lastAt: last.endedAt || last.startedAt || 0,
      lastCorrect: last.correct || 0,
      lastTotal: last.total || 0
    };
  }

  return {
    TOPICS: TOPICS,
    PAPERS: PAPERS,
    paperById: paperById,
    questionCountOf: questionCountOf,
    buildTopic: buildTopic,
    historyOf: historyOf
  };
});
