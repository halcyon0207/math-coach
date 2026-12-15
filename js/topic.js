/*
 * 复习重点专项 —— 对着《数学复习重点》里最容易出错的地方，一项一项单独练。
 *
 * 为什么单独成一层，不塞进综合卷：
 *   综合卷考的是"整本书都会不会"，37 题里塞 5 道易错题，练到也只是一遍；
 *   复习重点要的是**一个易错点连着练透** —— 5 种题型反复换数字，直到这一类不再错。
 *   所以这一层的题只来自对应知识点的模板，不掺别的单元，也不看掌握度。
 *
 * 五项就是《必背知识点汇总》里项目原先没覆盖的 5 个高频易错点（见 extend.js 第三批）：
 *   数位与计数单位 / 组合图形面积 / 面积单位 / 估算估大估小 / 质量单位与推算。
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

  // 一项有几题：这一项知识点的模板各出 1 题（现在每项 5 个模板 = 5 题）。
  // 不把同一模板出两次：说理、推理类模板的数字是写死的，第二遍就是同一道题重复。
  function questionCountOf(topicId) {
    var topic = topicById(topicId) || TOPICS[0];
    return Templates.byKp(topic.kp).length;
  }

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

  function topicById(id) {
    for (var i = 0; i < TOPICS.length; i++) if (TOPICS[i].id === id) return TOPICS[i];
    return null;
  }

  function shuffled(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  // 组一套专项：只从这一项的模板池里出题，不看掌握度、不看解锁档位。
  // 每个模板各出一题 —— 这一项的几种题型都练一遍，题序打乱。
  function buildTopic(state, rng, topicId) {
    var topic = topicById(topicId) || TOPICS[0];
    var order = shuffled(Templates.byKp(topic.kp).slice(), rng);

    var questions = [];
    order.forEach(function (tpl) {
      var q = Engine.buildQuestion(tpl, rng, 0);
      q.slotKind = 'topic';
      q.reason = '复习重点专项 · ' + topic.name;
      questions.push(q);
    });

    return {
      id: 'S' + Date.now(),
      seed: null,
      startedAt: Date.now(),
      endedAt: null,
      questions: questions,
      cursor: 0,
      mode: 'topic',
      topicId: topic.id,
      topicName: topic.name
    };
  }

  // 这一项练过几次、最近一次对了几道（给首页那五行显示）
  function historyOf(sessions, topicId) {
    var mine = (sessions || []).filter(function (s) {
      return s && s.mode === 'topic' && s.topicId === topicId;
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
    topicById: topicById,
    questionCountOf: questionCountOf,
    buildTopic: buildTopic,
    historyOf: historyOf
  };
});
