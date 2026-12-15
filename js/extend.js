/*
 * 期末补强包 —— 试卷暴露的 15 项缺口
 *
 * 为什么不直接塞进 templates.js（已经 6600 行）：
 *   这一批是"对着真实试卷补的"，和原有模板的来源不同，单独成文件能一眼看清
 *   补了什么、以后试卷再变也好整批替换。通过 install() 挂进现有体系，
 *   生成逻辑、错因归因、组卷、报告全部复用，不另起炉灶。
 *
 * 覆盖（按知识领域）：
 *   图形   —— 长方形周长、周长面积比较、周长相等面积不等、长×宽变化、量角器读数
 *   数量关系 —— 数量关系式填空、速度写法读法、填表题
 *   统计   —— 复式条形统计图、统计图组成部分、纵轴刻度
 *   数与运算 —— 组数题、竖式找错
 *   编码   —— 书架号
 *   角     —— 三角尺拼角反向
 *
 * 第三批（对着《2026 秋西师版四上数学必背知识点汇总》的高频易错补的 5 组）：
 *   数位与计数单位辨析（M4A-01-08）
 *   组合图形面积：去掉一部分（M4A-06-07）
 *   面积单位的正确使用、长宽单位不统一（M4A-06-08）
 *   估算：估大还是估小（M4A-04-08）
 *   质量单位与从小量推算大量（M4A-09-01，综合实践·节约一粒米）
 *
 * 每条都带 tier 1 辅助步 + tier 0 核心步，干扰项挂真实错因标签。
 * 题型不全是选择题：填空写数、判断对错、选择、解决问题都有。
 */
(function (root, factory) {
  var mod = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = mod;
  else root.Extend = mod;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---- 新增错因标签 ----
  var ERROR_TAGS = {
    PERIM_HALF: { label: '周长忘乘 2', advice: '长方形周长要把"长加宽"的结果再乘 2 —— 因为长方形有两条长、两条宽。' },
    PERIM_AS_AREA: { label: '把周长做成了面积', advice: '周长是绕一圈的长度（长+宽再×2），面积是里面的大小（长×宽），别混。' },
    AREA_AS_PERIM: { label: '把面积做成了周长', advice: '面积是长×宽，不是长加宽乘二。先想清楚问的是"一圈"还是"一片"。' },
    UNIT_COMPARE: { label: '拿不同单位比大小', advice: '周长用"厘米"，面积用"平方厘米"，单位不一样就不能比大小 —— 这不是同一类量。' },
    SCALE_LINEAR: { label: '以为边长扩大几倍面积也扩大几倍', advice: '长不变、宽扩大 2 倍，面积也扩大 2 倍；但如果长和宽都扩大 2 倍，面积要扩大 4 倍。' },
    EQUAL_NOT_SAME: { label: '以为周长相等面积就相等', advice: '周长相等的长方形，面积不一定相等 —— 越接近正方形，面积越大。' },
    RELATION_REVERSE2: { label: '三个量的关系式记反了', advice: '总价=单价×数量，路程=速度×时间。求总数用乘，求其中一个用除。' },
    SPEED_READ: { label: '速度的读法说错了', advice: '"300 千米/时"读作"300 千米每时"，斜杠读作"每"，不是"每小时 300 千米"以外的说法。' },
    TABLE_ROLE: { label: '表格里各栏对错了位置', advice: '先看表头写的是单价、数量还是总价，再决定用乘还是用除。' },
    LEGEND_MISS: { label: '复式统计图忘了画图例', advice: '复式条形统计图有两种颜色（或花纹）的直条，必须画图例说明每种代表什么，否则看不懂。' },
    AXIS_NOT_ZERO: { label: '纵轴起点不是 0', advice: '条形统计图的纵轴一般从 0 开始、每格一样多 —— 不然直条的长短就骗人了。' },
    AXIS_UNEVEN: { label: '纵轴刻度不均匀', advice: '纵轴每一格代表的数必须一样多（0、2、4、6…），不能忽大忽小。' },
    CELL_LEGEND: { label: '把图例当成了数据', advice: '图例是告诉你"哪种颜色代表什么"的，不是可以拿来比较的数据。' },
    PROTRACTOR_SCALE: { label: '量角器内外圈读反了', advice: '角的一边对着哪一圈的 0，就读哪一圈。从 0 开始往另一边数。' },
    PROTRACTOR_CENTER: { label: '没对准中心点', advice: '量角器的中心点要和角的顶点重合，0 刻度线要和角的一条边重合。' },
    LEADING_ZERO: { label: '把 0 放在了最高位', advice: '组数的时候，0 不能放在最高位 —— 放在最前面就不是八位数了。' },
    ZERO_READ_MISS: { label: '组出来的数读零个数不对', advice: '每级末尾的 0 不读，中间不管几个 0 都只读一个"零"。组完数先分级再读。' },
    VERTICAL_ALIGN: { label: '竖式数位没对齐', advice: '竖式里相同数位要对齐：个位对个位、十位对十位。错一位，整道题就错了。' },
    VERTICAL_CARRY: { label: '竖式进位/借位错了', advice: '哪一位满十要向前一位进 1（不够减要退 1 当 10），进完要记得加上。' },
    VERTICAL_ZERO: { label: '中间的 0 没参与运算', advice: '乘数中间有 0，这一位也要乘（0 乘任何数都得 0），不能跳过去。' },
    CODE_SEG_WRONG2: { label: '编码某一段的含义记串了', advice: '编码要按段读：先看题目给的规则，第几位表示什么，一段一段对过去。' },

    // ---- 第三批：复习重点里的高频易错 ----
    PLACE_UNIT_CONFUSE: { label: '数位和计数单位混了', advice: '“十万位”是数位（位置），“十万”是计数单位。说位置要带“位”字，说几个几不带“位”字。' },
    DIGIT_VALUE_WRONG: { label: '这个数字表示几个几弄错了', advice: '先看它在哪一位：千万位表示几个千万，十万位表示几个十万，千位表示几个千。' },
    PLACE_ORDER_WRONG: { label: '数位顺序记错了', advice: '从右往左数：个、十、百、千、万、十万、百万、千万、亿 —— 每四位一级。' },
    COMBO_ADD_NOT_SUB: { label: '去掉的部分没减，反而加上了', advice: '求剩下多少，要用总面积减去去掉部分的面积，不能加。' },
    COMBO_PART_WRONG: { label: '去掉那部分的面积算错了', advice: '先看清去掉的是什么图形、边长或长宽各是多少，单独算出它的面积，再从总面积里减。' },
    AREA_UNIT_SQUARE_LOST: { label: '面积单位漏了“平方”', advice: '面积是“面”的大小，单位要写平方厘米、平方分米、平方米，不能写成厘米、分米、米。' },
    AREA_LEN_MIX: { label: '长和宽的单位没统一', advice: '一个用分米、一个用厘米，先换成同一种单位再算面积。' },
    EST_DIR_UP: { label: '该往大估却往小估了', advice: '要证明钱够，就把单价或数量往大估；往大估后仍不超过带的钱，实际一定够。' },
    EST_JUDGE_WRONG: { label: '估的结果和带的钱比错了', advice: '往大估后算出的钱不超过带的钱，才能说一定够；超过了只能说不确定，不能直接说不够。' },
    EST_DIR_LOW: { label: '估的方向搞反了', advice: '把单价往小估，算出来的钱只会比实际少，不能用来证明钱够。' },
    MASS_RATE: { label: '质量单位进率记错了', advice: '1000 克 = 1 千克，1000 千克 = 1 吨。相邻质量单位的进率是 1000。' },
    MASS_UNIT_MIX: { label: '克、千克、吨没统一就计算', advice: '先看清每个数后面的单位，统一成同一个单位再算或比。' },
    SMALL_TO_BIG: { label: '从小量推算大量时倍数列错了', advice: '先算大量里有多少个“小份”，再乘每小份的数量。例如 10000 粒里有 100 个 100 粒。' }
  };

  // ---- 新增方法论 ----
  var METHODS = {
    'M-PERIMETER': {
      id: 'M-PERIMETER', name: '数清几条边',
      tip: '周长是绕图形一圈的长度。长方形有两条长、两条宽，所以周长 =（长 + 宽）× 2；正方形四条边一样长，周长 = 边长 × 4。',
      steps: ['先想清楚问的是"一圈"（周长）还是"一片"（面积）', '长方形把长和宽加起来再乘 2', '带上长度单位，不是平方单位']
    },
    'M-PERIM_AREA': {
      id: 'M-PERIM_AREA', name: '先分清是什么量',
      tip: '周长和面积是两种完全不同的量：周长是一圈的长度（厘米），面积是表面的大小（平方厘米）。单位不同，就不能说"相等"。',
      steps: ['先看单位：厘米是长度，平方厘米是面积', '单位不一样的两个数，不能直接比大小', '周长相等不代表面积也相等 —— 形状越接近正方形，面积越大']
    },
    'M-RELATION': {
      id: 'M-RELATION', name: '摆关系式',
      tip: '先摆关系式再代数：总价 = 单价 × 数量，路程 = 速度 × 时间。求总数用乘法，求其中一个用除法。',
      steps: ['先认出题目里哪个是单价（速度）、哪个是数量（时间）', '摆出"总数 = 每份 × 份数"', '求总数用乘，求每份或份数用除']
    },
    'M-TABLE': {
      id: 'M-TABLE', name: '看表头再算',
      tip: '填表题先看表头：这一栏是单价、数量还是总价。知道其中两栏，用关系式求第三栏。',
      steps: ['先看缺的那一栏叫什么', '把关系式写出来', '已知两栏求第三栏：求总数用乘，其余用除']
    },
    'M-STAT': {
      id: 'M-STAT', name: '先读图例再看数',
      tip: '复式条形统计图有两种直条，先看图例分清哪种代表什么，再看纵轴一格代表多少，最后比长短。',
      steps: ['先看标题知道统计的是什么', '看图例分清两种直条各代表什么', '看纵轴：从 0 开始、每格一样多', '再数每根直条到哪个刻度']
    },
    'M-PROTRACTOR': {
      id: 'M-PROTRACTOR', name: '两重合再读数',
      tip: '量角器两重合：中心点对准角的顶点，0 刻度线对准角的一条边。另一条边指着几就是几度 —— 从对准的那圈 0 开始读。',
      steps: ['中心点对准顶点', '0 刻度线对准一条边', '从这圈的 0 开始，看另一条边指到几']
    },
    'M-GROUPNUM': {
      id: 'M-GROUPNUM', name: '先定最高位',
      tip: '用几个数字组数：要最大就把大数往高位放，要最小就把小数往高位放 —— 但 0 不能放在最高位。组完按级读一遍，检查读几个零。',
      steps: ['最高位不能放 0', '要最大：从大到小往高位排', '要最小：把最小的非零数放最高位，0 紧跟后面', '组完分级读一遍，数读几个零']
    },
    'M-VERTICAL': {
      id: 'M-VERTICAL', name: '查竖式三步',
      tip: '查竖式错在哪：一看数位有没有对齐，二看进位/借位有没有忘，三看中间的 0 有没有乘。',
      steps: ['数位对齐了吗（个位对个位）', '该进位/借位的进了没有', '中间有 0 的那位乘了没有']
    },
    'M-CODE2': {
      id: 'M-CODE2', name: '按段读码',
      tip: '编码题按段读：题目会告诉你第几位表示什么，一段一段对过去，别把两段的意思串在一起。',
      steps: ['先把题目给的编码规则看清：第几位表示什么', '要问哪一段，就定位到那几位', '按规则把那几位翻译成意思']
    },
    'M-MAKEANGLE2': {
      id: 'M-MAKEANGLE2', name: '凑一凑三角尺',
      tip: '一副三角尺有 30°、45°、60°、90°。能拼出的角是这几个数相加或相减的结果：15°、75°、105°、120°、135°、150°、180°。不是这些度数的就拼不出。',
      steps: ['写出四个角：30、45、60、90', '把两个角相加或相减，看能不能得到目标度数', '凑不出就是不能用一副三角尺画出']
    },
    'M-PLACE-UNIT': {
      id: 'M-PLACE-UNIT', name: '数位带“位”，单位不带',
      tip: '数位是位置（个位、十位……十万位），计数单位是数（一、十、百……十万）。“十万位”是数位，“十万”是计数单位；一个数字在哪一位，就表示有几个那样的计数单位。',
      steps: ['先看数字在哪一位 —— 带“位”字的是数位', '再看它表示几个几 —— 不带“位”字的是计数单位', '从右往左数：个、十、百、千、万、十万、百万、千万、亿']
    },
    'M-COMBO-AREA': {
      id: 'M-COMBO-AREA', name: '先看整块，再减去去掉的',
      tip: '组合图形求剩余面积：剩余面积 = 总面积 − 去掉部分的面积。先看清大图形和去掉的小图形各是什么、各用哪条边。',
      steps: ['看清整个大图形是什么，算出总面积', '看清去掉（或剪去）的部分是什么图形，算出它的面积', '用总面积减去去掉的面积，别加错了']
    },
    'M-AREA-UNIT': {
      id: 'M-AREA-UNIT', name: '面积单位要带“平方”',
      tip: '面积是面的大小，单位是平方厘米、平方分米、平方米；长度是线有多长，单位是厘米、分米、米。写面积答案别漏“平方”；长和宽单位不同要先统一。',
      steps: ['先看清求的是周长（一圈）还是面积（一片）', '面积单位的“平方”不能丢', '长和宽单位不一样，先换成同一种单位再算']
    },
    'M-ESTIMATE-DIR': {
      id: 'M-ESTIMATE-DIR', name: '先定估大还是估小',
      tip: '判断“钱够不够”：把单价往大估，估出来的总钱数不超过带的钱，实际一定够；往小估只能说明至少花这么多，不能证明够。',
      steps: ['先想清楚要证明“够”', '要证明“够”，把每份价钱或数量往大估', '估完和带的钱比：估大了都不超过，就一定够']
    },
    'M-MASS': {
      id: 'M-MASS', name: '先统一单位，再乘份数',
      tip: '质量单位：1000 克 = 1 千克，1000 千克 = 1 吨。从小量推算大量：先算大量里有多少个小份，再乘每小份的数量。',
      steps: ['看清每个数后面的质量单位', '先统一单位：1000 克 = 1 千克，1000 千克 = 1 吨', '从小量推大量：先算有几个小份，再乘每份的数量']
    }
  };

  // ---- 新增知识点 ----
  var KNOWLEDGE = [
    {
      id: 'M4A-06-05', name: '长方形、正方形的周长',
      unit: '第六单元　长方形、正方形的面积', bookPage: 80, prereq: [],
      difficultyBase: 0.4, method: 'M-PERIMETER', implemented: true
    },
    {
      id: 'M4A-06-06', name: '周长与面积的辨析',
      unit: '第六单元　长方形、正方形的面积', bookPage: 82, prereq: ['M4A-06-05', 'M4A-06-01'],
      difficultyBase: 0.55, method: 'M-PERIM_AREA', implemented: true
    },
    {
      id: 'M4A-05-04', name: '数量关系式与填表',
      unit: '第五单元　常见的数量关系', bookPage: 68, prereq: ['M4A-05-01', 'M4A-05-02'],
      difficultyBase: 0.5, method: 'M-TABLE', implemented: true
    },
    {
      id: 'M4A-07-02', name: '复式条形统计图',
      unit: '第七单元　条形统计图', bookPage: 108, prereq: ['M4A-07-01'],
      difficultyBase: 0.5, method: 'M-STAT', implemented: true
    },
    {
      id: 'M4A-02-05', name: '量角器读数',
      unit: '第二单元　角的度量', bookPage: 24, prereq: ['M4A-02-02'],
      difficultyBase: 0.45, method: 'M-PROTRACTOR', implemented: true
    },
    {
      id: 'M4A-01-07', name: '组数与读零',
      unit: '第一单元　万以上数的认识', bookPage: 12, prereq: ['M4A-01-03'],
      difficultyBase: 0.6, method: 'M-GROUPNUM', implemented: true
    },
    {
      id: 'M4A-04-07', name: '竖式找错',
      unit: '第四单元　两、三位数乘两位数', bookPage: 52, prereq: ['M4A-04-03'],
      difficultyBase: 0.6, method: 'M-VERTICAL', implemented: true
    },
    {
      id: 'M4A-08-02', name: '编码规则（书架号等）',
      unit: '综合与实践　生活中的编码', bookPage: 27, prereq: ['M4A-08-01'],
      difficultyBase: 0.5, method: 'M-CODE2', implemented: true
    },
    // ---- 第三批：对着《必背知识点汇总》的高频易错补的 5 个知识点 ----
    {
      id: 'M4A-01-08', name: '数位与计数单位',
      unit: '第一单元　万以上数的认识', bookPage: 6, prereq: ['M4A-01-03'],
      difficultyBase: 0.42, method: 'M-PLACE-UNIT', implemented: true
    },
    {
      id: 'M4A-06-07', name: '组合图形面积（去掉一部分）',
      unit: '第六单元　长方形、正方形的面积', bookPage: 82, prereq: ['M4A-06-01'],
      difficultyBase: 0.42, method: 'M-COMBO-AREA', implemented: true
    },
    {
      id: 'M4A-06-08', name: '面积单位的正确使用',
      unit: '第六单元　长方形、正方形的面积', bookPage: 78, prereq: ['M4A-06-01', 'M4A-06-04'],
      difficultyBase: 0.42, method: 'M-AREA-UNIT', implemented: true
    },
    {
      id: 'M4A-04-08', name: '估算：估大与估小',
      unit: '第四单元　两、三位数乘两位数', bookPage: 57, prereq: ['M4A-04-06'],
      difficultyBase: 0.42, method: 'M-ESTIMATE-DIR', implemented: true
    },
    {
      id: 'M4A-09-01', name: '质量单位与从小量推算大量',
      unit: '综合实践　节约一粒米', bookPage: 110, prereq: ['M4A-04-01'],
      difficultyBase: 0.42, method: 'M-MASS', implemented: true
    }
  ];

  // 通用守卫：干扰项绝不能等于正确答案，否则孩子答对了却被判错。
  // 撞车时按候选池往后找第一个不等于答案、也不重复的替代值。
  function safeDistractors(answer, list, pool) {
    var a = Number(answer);
    var used = {};
    return list.map(function (d) {
      var v = Number(d.value);
      var i = 0;
      while ((v === a || used[v]) && i < pool.length) { v = Number(pool[i++]); }
      used[v] = 1;
      return { value: v, tag: d.tag };
    });
  }

  // 辅助：把一个"正确选项 + 若干错项"洗牌后返回，正确答案标 value=1
  function opts(rng, shuffle, correct, wrongs) {
    var arr = [{ value: 1, label: correct.label, tag: null }];
    wrongs.slice(0, 3).forEach(function (w, i) {
      arr.push({ value: i + 2, label: w.label, tag: w.tag });
    });
    return shuffle(rng, arr);
  }

  // ====================== 模板家族 ======================
  // 每个家族返回一个完整的 template 对象；生成逻辑和原模板一致。
  var FAMILIES = {};

  // 1. 长方形周长：给长宽求周长 / 已知周长和一边求另一边
  FAMILIES.rectPerimeter = function (spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var tools = spec._tools;
        var a = tools.pickInt(rng, 4, 18), b = tools.pickInt(rng, 3, 15);
        if (a === b) b += 1;
        var per = (a + b) * 2;
        var askSide = !!spec.askSide;
        return {
          stem: askSide
            ? ('一个长方形的周长是 ' + per + ' 厘米，长是 ' + a + ' 厘米，它的宽是多少厘米？')
            : ('一个长方形长 ' + a + ' 厘米、宽 ' + b + ' 厘米，它的周长是多少厘米？'),
          steps: [
            {
              id: 'formula', tier: 1, type: 'choice',
              prompt: '周长要约的是哪几条边？',
              answer: 1,
              options: opts(rng, tools.shuffle,
                { label: '两条长 + 两条宽', tag: null },
                [{ label: '一条长 + 一条宽', tag: 'PERIM_HALF' },
                 { label: '长 × 宽', tag: 'PERIM_AS_AREA' }]),
              hint: '周长是绕一圈的长度，长方形有两条长、两条宽。',
              teach: ['长方形周长 =（长 + 宽）× 2']
            },
            {
              id: 'final', tier: 0, type: 'number',
              prompt: askSide ? '宽是多少厘米？' : '周长是多少厘米？',
              answer: askSide ? b : per,
              distractors: safeDistractors(askSide ? b : per, askSide
                ? [{ value: per - a, tag: 'PERIM_HALF' }, { value: a, tag: 'RELATION_REVERSE2' }]
                : [{ value: a + b, tag: 'PERIM_HALF' }, { value: a * b, tag: 'PERIM_AS_AREA' }],
                [a + b + 1, a * b + 1, per + 2, b + 1, a + 1]),
              hint: askSide ? '先用周长 ÷ 2 求出"长 + 宽"，再减去长。' : '先算长加宽，再乘 2。',
              teach: askSide
                ? ['周长 ÷ 2 = 长 + 宽：' + per + ' ÷ 2 = ' + (a + b), (a + b) + ' − ' + a + ' = ' + b + '（厘米）']
                : ['（' + a + ' + ' + b + '）× 2 = ' + per + '（厘米）']
            }
          ],
          facts: { kind: 'rect-perimeter', a: a, b: b, perimeter: per, askSide: askSide, expect: askSide ? b : per }
        };
      }
    };
  };

  // 2. 周长与面积比较：判断题（真·两选项）
  FAMILIES.perimAreaCompare = function (spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var tools = spec._tools;
        var side = tools.pickInt(rng, 3, 9);
        var per = side * 4, area = side * side;
        var same = per === area; // 只有 side=4 时数值相等
        // 题目固定取 4 厘米这一经典坑：周长 16 厘米、面积 16 平方厘米，数值相同但单位不同
        var s = 4;
        return {
          stem: '一个正方形边长 4 厘米，它的周长是 16 厘米，面积是 16 平方厘米，所以它的周长和面积相等。（判断对错）',
          steps: [
            {
              id: 'unit', tier: 1, type: 'choice',
              prompt: '周长和面积用的单位一样吗？',
              answer: 1,
              options: opts(rng, tools.shuffle,
                { label: '不一样：厘米 和 平方厘米', tag: null },
                [{ label: '一样，都是厘米', tag: 'UNIT_COMPARE' },
                 { label: '一样，都是平方厘米', tag: 'UNIT_COMPARE' }]),
              hint: '周长量的是线有多长，面积量的是面有多大。',
              teach: ['周长用长度单位（厘米），面积用面积单位（平方厘米）']
            },
            {
              id: 'final', tier: 0, type: 'choice',
              prompt: '这句话对不对？',
              answer: 2,
              options: tools.shuffle(rng, [
                { value: 1, label: '对', tag: 'UNIT_COMPARE' },
                { value: 2, label: '错', tag: null }
              ]),
              hint: '两个数长得一样，但单位不一样，能说它们"相等"吗？',
              teach: ['16 厘米和 16 平方厘米是两种完全不同的量，不能比较大小', '只能说"数值相同"，不能说"周长和面积相等"']
            }
          ],
          facts: { kind: 'perim-area-compare', side: s, perimeter: 16, area: 16, expect: 2 }
        };
      }
    };
  };

  // 3. 周长相等面积不一定相等：判断题
  FAMILIES.equalPerimDiffArea = function (spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var tools = spec._tools;
        // 周长都是 20：1×9 面积 9，2×8 面积 16，3×7 面积 21，4×6 面积 24。
        // 不取 5×5 —— 它和正方形一样是 25，面积"相等"了，和这道题要说的相反。
        var pairs = [[1, 9, 9], [2, 8, 16], [3, 7, 21], [4, 6, 24]];
        var p = tools.shuffle(rng, pairs)[0];
        return {
          stem: '两个长方形的周长都是 20 厘米，一个长 ' + p[0] + ' 厘米、宽 ' + p[1] + ' 厘米，另一个是边长 5 厘米的正方形。它们的面积一定相等。（判断对错）',
          steps: [
            {
              id: 'calc', tier: 1, type: 'number',
              prompt: '第一个长方形的面积是多少平方厘米？',
              answer: p[2],
              distractors: [{ value: 20, tag: 'UNIT_COMPARE' }, { value: 25, tag: 'EQUAL_NOT_SAME' }],
              hint: '面积 = 长 × 宽。',
              teach: [p[0] + ' × ' + p[1] + ' = ' + p[2] + '（平方厘米）']
            },
            {
              id: 'final', tier: 0, type: 'choice',
              prompt: '它们的面积一定相等吗？',
              answer: 2,
              options: tools.shuffle(rng, [
                { value: 1, label: '对', tag: 'EQUAL_NOT_SAME' },
                { value: 2, label: '错', tag: null }
              ]),
              hint: '第一个面积是 ' + p[2] + '，正方形面积是 25，一样吗？',
              teach: ['周长都是 20，但面积一个是 ' + p[2] + '、一个是 25', '周长相等的长方形，形状越接近正方形，面积越大']
            }
          ],
          facts: { kind: 'equal-perim-diff-area', a: p[0], b: p[1], area1: p[2], area2: 25, expect: 2 }
        };
      }
    };
  };

  // 4. 长不变宽扩大：面积怎么变
  FAMILIES.areaScale = function (spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var tools = spec._tools;
        var a = tools.pickInt(rng, 3, 12), b = tools.pickInt(rng, 2, 9);
        var k = tools.pickInt(rng, 2, 4);
        var oldArea = a * b, newArea = a * (b * k);
        return {
          stem: '一个长方形，长 ' + a + ' 厘米不变，宽从 ' + b + ' 厘米扩大到原来的 ' + k + ' 倍。它的面积会怎样？',
          steps: [
            {
              id: 'newarea', tier: 1, type: 'number',
              prompt: '扩大后的宽是多少厘米？',
              answer: b * k,
              distractors: safeDistractors(b * k,
                [{ value: b + k, tag: 'SCALE_LINEAR' }, { value: k, tag: 'SCALE_LINEAR' }],
                [b + k + 1, b * 2, k + 1, b + 1]),
              hint: '扩大到原来的 ' + k + ' 倍，就是乘 ' + k + '。',
              teach: [b + ' × ' + k + ' = ' + (b * k) + '（厘米）']
            },
            {
              id: 'final', tier: 0, type: 'choice',
              prompt: '面积会扩大到原来的几倍？',
              answer: 1,
              options: opts(rng, tools.shuffle,
                { label: k + ' 倍', tag: null },
                [{ label: '不变', tag: 'SCALE_LINEAR' },
                 { label: (k * k) + ' 倍', tag: 'SCALE_LINEAR' }]),
              hint: '长不变，宽扩大 ' + k + ' 倍，面积也跟着扩大 ' + k + ' 倍。',
              teach: ['原来面积 ' + a + '×' + b + ' = ' + oldArea, '现在面积 ' + a + '×' + (b * k) + ' = ' + newArea,
                newArea + ' ÷ ' + oldArea + ' = ' + k + '，所以面积扩大到原来的 ' + k + ' 倍']
            }
          ],
          facts: { kind: 'area-scale', a: a, b: b, k: k, oldArea: oldArea, newArea: newArea, expect: 1 }
        };
      }
    };
  };

  // 5. 数量关系式填空
  FAMILIES.relationFill = function (spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var tools = spec._tools;
        var isPrice = !!spec.isPrice;
        var right = isPrice ? '总价 = 单价 × 数量' : '路程 = 速度 × 时间';
        var eg = tools.pickInt(rng, 3, 20);
        return {
          stem: isPrice
            ? ('每本本子 ' + eg + ' 元，买 5 本。像"总价 = ______ × ______"这样的关系式，横线里填什么？')
            : ('每小时走 ' + eg + ' 千米，走了 5 小时。像"路程 = ______ × ______"这样的关系式，横线里填什么？'),
          steps: [
            {
              id: 'which', tier: 1, type: 'choice',
              prompt: '"每份是多少"在' + (isPrice ? '这道题' : '这道题') + '里叫什么？',
              answer: 1,
              options: opts(rng, tools.shuffle,
                { label: isPrice ? '单价' : '速度', tag: null },
                [{ label: isPrice ? '数量' : '时间', tag: 'RELATION_REVERSE2' },
                 { label: isPrice ? '总价' : '路程', tag: 'RELATION_REVERSE2' }]),
              hint: isPrice ? '一样东西多少钱，叫单价。' : '每小时（每分钟）走多远，叫速度。',
              teach: [isPrice ? '单价 × 数量 = 总价' : '速度 × 时间 = 路程']
            },
            {
              id: 'final', tier: 0, type: 'choice',
              prompt: '正确的关系式是哪一个？',
              answer: 1,
              options: opts(rng, tools.shuffle,
                { label: right, tag: null },
                [{ label: isPrice ? '总价 = 总价 × 数量' : '路程 = 时间 × 时间', tag: 'RELATION_REVERSE2' },
                 { label: isPrice ? '总价 = 单价 ÷ 数量' : '路程 = 速度 ÷ 时间', tag: 'RELATION_REVERSE2' }]),
              hint: '求"一共多少"，用每份的 × 份数。',
              teach: [right, '知道其中两个，求第三个就用除法。']
            }
          ],
          facts: { kind: 'relation-fill', isPrice: isPrice, answer: right, expect: 1 }
        };
      }
    };
  };

  // 6. 速度的写法与读法
  FAMILIES.speedRead = function (spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var tools = spec._tools;
        var n = tools.pickInt(rng, 40, 900);
        var unit = tools.shuffle(rng, ['千米', '米'])[0];
        var time = tools.shuffle(rng, ['时', '分'])[0];
        var text = n + ' ' + unit + '/' + time;
        var right = n + ' ' + unit + '每' + time;
        return {
          stem: '速度 "' + text + '" 读作什么？',
          steps: [
            {
              id: 'slash', tier: 1, type: 'choice',
              prompt: '速度写法里的斜杠 "/" 读作什么？',
              answer: 1,
              options: opts(rng, tools.shuffle,
                { label: '每', tag: null },
                [{ label: '除以', tag: 'SPEED_READ' },
                 { label: '分之', tag: 'SPEED_READ' }]),
              hint: '300 千米/时，意思是每小时走 300 千米。',
              teach: ['斜杠 "/" 在速度里读作"每"']
            },
            {
              id: 'final', tier: 0, type: 'choice',
              prompt: '"' + text + '" 正确的读法是：',
              answer: 1,
              options: opts(rng, tools.shuffle,
                { label: right, tag: null },
                [{ label: n + ' ' + unit + '每' + time + '多少', tag: 'SPEED_READ' },
                 { label: '每 ' + n + ' ' + unit + ' 走 ' + time, tag: 'SPEED_READ' }]),
              hint: '按"数 + 单位 + 每 + 时间"的顺序读。',
              teach: [text + ' 读作 "' + right + '"']
            }
          ],
          facts: { kind: 'speed-read', text: text, read: right, expect: 1 }
        };
      }
    };
  };

  // 7. 填表题（单价数量总价 / 速度时间路程）
  FAMILIES.tableFill = function (spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var tools = spec._tools;
        var isPrice = !!spec.isPrice;
        var a = tools.pickInt(rng, 3, 25);   // 单价或速度
        var b = tools.pickInt(rng, 2, 12);   // 数量或时间
        var c = a * b;                       // 总价或路程
        var missing = tools.shuffle(rng, ['a', 'b', 'c'])[0];
        var n1 = isPrice ? '单价' : '速度', n2 = isPrice ? '数量' : '时间', n3 = isPrice ? '总价' : '路程';
        var unit1 = isPrice ? '元' : '千米';
        var stem = '填表：' + n1 + ' ' + (missing === 'a' ? '（　）' : a + ' ' + unit1) +
          '，' + n2 + ' ' + (missing === 'b' ? '（　）' : b + (isPrice ? ' 个' : ' 时')) +
          '，' + n3 + ' ' + (missing === 'c' ? '（　）' : c + (isPrice ? ' 元' : ' 千米')) + '。求括号里的数。';
        var answer = missing === 'a' ? a : (missing === 'b' ? b : c);
        var wrong = missing === 'c' ? [a + b, a] : [c, a + b];
        return {
          stem: stem,
          steps: [
            {
              id: 'role', tier: 1, type: 'choice',
              prompt: '这张表里缺的是哪一类量？',
              answer: missing === 'c' ? 1 : (missing === 'a' ? 2 : 3),
              // 正确答案那条不能带 tag —— 否则选对了也会被记成错因。
              options: tools.shuffle(rng, [
                { value: 1, label: n3 + '（总数）', tag: missing === 'c' ? null : 'TABLE_ROLE' },
                { value: 2, label: n1 + '（每份）', tag: missing === 'a' ? null : 'TABLE_ROLE' },
                { value: 3, label: n2 + '（份数）', tag: missing === 'b' ? null : 'TABLE_ROLE' }
              ]),
              hint: '先看括号在哪个位置。',
              teach: [n1 + ' × ' + n2 + ' = ' + n3]
            },
            {
              id: 'final', tier: 0, type: 'number',
              prompt: '括号里应填多少？',
              answer: answer,
              distractors: safeDistractors(answer,
                [{ value: wrong[0], tag: 'RELATION_REVERSE2' }, { value: wrong[1], tag: 'TABLE_ROLE' }],
                [c + 1, a + b + 1, a + 1, b + 1, a * 2, b * 2]),
              hint: missing === 'c' ? '求总数用乘法。' : '知道总数和其中一个，用除法。',
              teach: [n1 + ' × ' + n2 + ' = ' + n3,
                a + ' × ' + b + ' = ' + c,
                '所以括号里填 ' + answer]
            }
          ],
          facts: { kind: 'table-fill', a: a, b: b, c: c, missing: missing, isPrice: isPrice, expect: answer }
        };
      }
    };
  };

  // 8. 复式条形统计图（看图例）
  FAMILIES.doubleBar = function (spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var tools = spec._tools;
        var question = spec.question || 'legend';
        var aName = tools.shuffle(rng, ['男生', '女生', '一班', '二班'])[0];
        var bName = aName === '男生' ? '女生' : (aName === '女生' ? '男生' : (aName === '一班' ? '二班' : '一班'));
        if (question === 'legend') {
          return {
            stem: '一张复式条形统计图里，有红色和蓝色 2 种直条，分别代表"' + aName + '"和"' + bName + '"这 2 组数据。这张图必须有什么，才能看出哪种颜色代表谁？',
            steps: [
              { id: 'what', tier: 1, type: 'choice', prompt: '复式条形统计图和单式的最大区别是什么？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: '有两组直条，要能分清各代表谁', tag: null },
                  [{ label: '直条画得更长', tag: 'LEGEND_MISS' },
                   { label: '纵轴刻度更多', tag: 'AXIS_UNEVEN' }]),
                hint: '复式就是同一项里有两组数据要比较。', teach: ['复式条形统计图要能同时比较两组数据。'] },
              { id: 'final', tier: 0, type: 'choice', prompt: '靠什么分清两种直条各代表谁？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: '图例', tag: null },
                  [{ label: '标题', tag: 'LEGEND_MISS' },
                   { label: '横轴', tag: 'LEGEND_MISS' }]),
                hint: '图例就是说明每种颜色（花纹）代表什么的小方框。', teach: ['复式条形统计图必须有图例。'] }
            ],
            facts: { kind: 'double-bar', ask: 'legend', expect: 1 }
          };
        }
        // question === 'axis'：纵轴必须从 0 开始、每格一样多
        return {
          stem: '画一张纵轴只到 20 的条形统计图时，刻度应该怎样标才对？',
          steps: [
            { id: 'start', tier: 1, type: 'choice', prompt: '纵轴最下面一格应该从几开始？',
              answer: 1,
              options: opts(rng, tools.shuffle,
                { label: '从 0 开始', tag: null },
                [{ label: '从 1 开始', tag: 'AXIS_NOT_ZERO' },
                 { label: '随便从几开始都行', tag: 'AXIS_NOT_ZERO' }]),
              hint: '不从 0 开始，直条长短就会骗人。', teach: ['纵轴一般从 0 开始。'] },
            { id: 'final', tier: 0, type: 'choice', prompt: '每一格代表的数应该怎样？',
              answer: 1,
              options: opts(rng, tools.shuffle,
                { label: '每格一样多', tag: null },
                [{ label: '越大越密', tag: 'AXIS_UNEVEN' },
                 { label: '想标几就标几', tag: 'AXIS_UNEVEN' }]),
              hint: '0、2、4、6…这样一格一格加同样的数。', teach: ['纵轴刻度要均匀：每格代表的数相同。'] }
          ],
          facts: { kind: 'double-bar', ask: 'axis', expect: 1 }
        };
      }
    };
  };

  // 9. 统计图组成部分
  FAMILIES.statParts = function (spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var tools = spec._tools;
        return {
          stem: '一张条形统计图有 4 个常见部分：标题、横轴、纵轴、直条。下面哪一项不是它必须有的？',
          steps: [
            { id: 'know', tier: 1, type: 'choice', prompt: '统计图最上面一般写什么？',
              answer: 1,
              options: opts(rng, tools.shuffle,
                { label: '标题，说明统计的是什么', tag: null },
                [{ label: '一道算式', tag: 'CELL_LEGEND' },
                 { label: '一段故事', tag: 'CELL_LEGEND' }]),
              hint: '看图先要看懂它在统计什么。', teach: ['统计图要有标题。'] },
            { id: 'final', tier: 0, type: 'choice', prompt: '哪一项不是必须的？',
              answer: 1,
              options: opts(rng, tools.shuffle,
                { label: '一道计算题', tag: null },
                [{ label: '标题', tag: 'CELL_LEGEND' },
                 { label: '横轴和纵轴', tag: 'CELL_LEGEND' }]),
              hint: '标题、横轴、纵轴、刻度都是看懂图要用的。',
              teach: ['条形统计图一般有：标题、横轴、纵轴、刻度；复式的还要有图例。'] }
          ],
          facts: { kind: 'stat-parts', expect: 1 }
        };
      }
    };
  };

  // 10. 量角器读数
  FAMILIES.protractor = function (spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var tools = spec._tools;
        var deg = tools.pickInt(rng, 2, 17) * 10 + tools.pickInt(rng, 0, 1) * 5;
        if (deg > 175) deg = 90;
        var other = deg > 90 ? 180 - deg : deg + 90;
        var base = spec.base !== undefined ? spec.base : 0; // 0=对准内圈0, 1=对准外圈0
        var read = base === 0 ? deg : 180 - deg;
        return {
          stem: '用量角器量一个角：把中心点对准顶点，角的一条边对着量角器的 0 刻度线，另一条边指着 ' +
            (base === 0 ? deg : (180 - deg)) + '° 和 ' + (base === 0 ? (180 - deg) : deg) +
            '° 两个刻度。这个角是多少度？',
          steps: [
            { id: 'align', tier: 1, type: 'choice', prompt: '读数前要先对准什么？',
              answer: 1,
              options: opts(rng, tools.shuffle,
                { label: '中心点对准顶点，0 线对准一条边', tag: null },
                [{ label: '随便放上去就能读', tag: 'PROTRACTOR_CENTER' },
                 { label: '只要边压住刻度就行', tag: 'PROTRACTOR_CENTER' }]),
              hint: '量角器要"两重合"。', teach: ['中心点对准顶点，0 刻度线对准角的一条边。'] },
            { id: 'final', tier: 0, type: 'number', prompt: '这个角是多少度？',
              answer: read,
              distractors: safeDistractors(read,
                [{ value: 180 - read, tag: 'PROTRACTOR_SCALE' }, { value: 90 - read, tag: 'PROTRACTOR_SCALE' }],
                [180 - read, read + 10, 90, read - 5]),
              hint: '从对准 0 的那一圈开始数，读到另一条边指着几。',
              teach: ['从 0 刻度那圈读起，另一条边指着 ' + read + '°', '所以这个角是 ' + read + '°'] }
          ],
          facts: { kind: 'protractor', deg: deg, read: read, expect: read }
        };
      }
    };
  };

  // 11. 组数题
  FAMILIES.groupNumber = function (spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var tools = spec._tools;
        var digits = [0, 0, 0, 2, 3, 5, 8];
        var wantMax = !!spec.wantMax;
        var arr = digits.slice();
        // 七个数字全用上，组出来一定是七位数。
        // 最大：从大到小排 → 8532000
        // 最小：最小的非零数（2）放最高位，剩下六位从小到大排 → 2000358
        var sortedDesc = arr.slice().sort(function (x, y) { return y - x; });
        var sortedAsc = arr.slice().sort(function (x, y) { return x - y; });
        var first = sortedAsc[0];                    // 0，不能放最高位
        var firstNonZero = sortedAsc.filter(function (d) { return d !== 0; })[0]; // 2
        var restAsc = sortedAsc.slice();
        restAsc.splice(restAsc.indexOf(firstNonZero), 1);
        var answerStr;
        if (wantMax) {
          answerStr = sortedDesc.join('');
        } else {
          answerStr = String(firstNonZero) + restAsc.join('');
        }
        // 干扰项必须是"看起来像但不是"的数，且绝不能和答案相同。
        // ① 0 放首位（不是七位数）② 把 0 全挤到中间（读零个数错）
        var wrongLeading = '0' + sortedDesc.join('');
        var wrongZeros = wantMax ? '8530200' : '2300005';
        return {
          stem: '用 0、0、0、2、3、5、8 这七个数字组成一个七位数。' +
            (wantMax ? '最大的七位数是多少？' : '最小的七位数是多少？'),
          steps: [
            { id: 'high', tier: 1, type: 'choice', prompt: '最高位上能不能放 0？',
              answer: 2,
              options: tools.shuffle(rng, [
                { value: 1, label: '能', tag: 'LEADING_ZERO' },
                { value: 2, label: '不能', tag: null }
              ]),
              hint: '最高位放 0，就不是七位数了。', teach: ['组数时 0 不能放在最高位。'] },
            { id: 'final', tier: 0, type: 'number', prompt: (wantMax ? '最大' : '最小') + '的七位数是多少？',
              answer: Number(answerStr),
              distractors: safeDistractors(Number(answerStr),
                [{ value: Number(wrongLeading), tag: 'LEADING_ZERO' },
                 { value: Number(wrongZeros), tag: 'ZERO_READ_MISS' }],
                [8532001, 2000359, 20000359, 8235000, 2005300]),
              hint: wantMax ? '把大数字往高位放。' : '把最小的非零数字放最高位，0 紧跟后面。',
              teach: [(wantMax ? '从大到小排：' : '最小非零数放首位，再从小到大：') + answerStr,
                '所以答案是 ' + answerStr] }
          ],
          facts: { kind: 'group-number', wantMax: wantMax, answer: answerStr, expect: Number(answerStr) }
        };
      }
    };
  };

  // 12. 竖式找错
  FAMILIES.verticalFind = function (spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var tools = spec._tools;
        var kind = spec.errorKind || 'align'; // align / zero / carry
        var a = tools.pickInt(rng, 12, 89), b = tools.pickInt(rng, 11, 49);
        var correct = a * b;
        var stem, right, wrongs, teach;
        if (kind === 'align') {
          stem = '小明算 ' + a + ' × ' + b + ' 时，把十位乘出来的结果没有向左错开一位，就直接和个位乘的结果相加了。他错在哪一步？';
          right = '十位乘出来的数没有错开一位';
          wrongs = [{ label: '个位乘错了', tag: 'VERTICAL_CARRY' }, { label: '最后加法算错了', tag: 'VERTICAL_ALIGN' }];
          teach = ['用十位去乘，得到的结果末尾要补一个 0（向左错开一位）', '再和个位乘的结果相加，才是正确答案'];
        } else if (kind === 'zero') {
          a = tools.pickInt(rng, 2, 8) * 100 + tools.pickInt(rng, 1, 9) * 10 + tools.pickInt(rng, 1, 9);
          a = Math.floor(a / 10) * 10 + 5; // 十位是 5 的三位数，确保中间不是 0
          a = parseInt(String(a).charAt(0) + '0' + String(a).charAt(2), 10); // 十位改成 0
          stem = '小红算 ' + a + ' × ' + b + ' 时，把乘数中间的 0 直接跳过去没乘。她错在哪一步？';
          right = '中间的 0 也要乘，不能跳过去';
          wrongs = [{ label: '个位乘错了', tag: 'VERTICAL_CARRY' }, { label: '数位没对齐', tag: 'VERTICAL_ALIGN' }];
          teach = ['乘数中间有 0，这一位也要参与运算：0 乘任何数都得 0', '跳过不乘，后面数位就全错了'];
        } else {
          stem = '小刚算 ' + a + ' × ' + b + ' 时，某一位满十了却没有向前一位进 1。他错在哪一步？';
          right = '满十没有向前一位进 1';
          wrongs = [{ label: '数位没对齐', tag: 'VERTICAL_ALIGN' }, { label: '中间的 0 跳过了', tag: 'VERTICAL_ZERO' }];
          teach = ['哪一位相乘满十，要向前一位进 1', '进上来的 1 在下一次计算时要加上去'];
        }
        return {
          stem: stem,
          steps: [
            { id: 'check', tier: 1, type: 'choice', prompt: '查竖式先查什么？',
              answer: 1,
              options: opts(rng, tools.shuffle,
                { label: '数位是否对齐、进位是否忘了', tag: null },
                [{ label: '字写得漂不漂亮', tag: 'VERTICAL_ALIGN' },
                 { label: '直接看答案对不对', tag: 'VERTICAL_ALIGN' }]),
              hint: '竖式错，多半错在对齐或进位。', teach: ['查竖式一看对齐、二看进位、三看中间的 0。'] },
            { id: 'final', tier: 0, type: 'choice', prompt: '他错在哪一步？',
              answer: 1,
              options: opts(rng, tools.shuffle, { label: right, tag: null }, wrongs),
              hint: '对照"对齐—进位—中间的0"这三步想想。', teach: teach }
          ],
          facts: { kind: 'vertical-find', errorKind: kind, a: a, b: b, correct: correct, expect: 1 }
        };
      }
    };
  };

  // 13. 书架号 / 编码规则
  FAMILIES.shelfCode = function (spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var tools = spec._tools;
        var floor = tools.pickInt(rng, 2, 9);
        var zone = tools.pickInt(rng, 1, 9);
        var group = tools.pickInt(rng, 1, 9);
        var no = tools.pickInt(rng, 10, 99);
        var code = '0' + floor + '0' + zone + '0' + group + (no < 10 ? '0' : '') + no;
        // 规则：前两位楼层、三四位区、五六位组、最后两位序号
        var ask = spec.ask || 'zone';
        var Q = {
          floor: { q: '前两位表示什么？', right: '楼层', wrong: [{ label: '区', tag: 'CODE_SEG_WRONG2' }, { label: '序号', tag: 'CODE_SEG_WRONG2' }], ans: floor },
          zone: { q: '第 3、4 位表示什么？', right: '区', wrong: [{ label: '楼层', tag: 'CODE_SEG_WRONG2' }, { label: '组', tag: 'CODE_SEG_WRONG2' }], ans: zone },
          group: { q: '第 5、6 位表示什么？', right: '组', wrong: [{ label: '区', tag: 'CODE_SEG_WRONG2' }, { label: '序号', tag: 'CODE_SEG_WRONG2' }], ans: group },
          no: { q: '最后两位表示什么？', right: '这个区这一组的第几号', wrong: [{ label: '楼层', tag: 'CODE_SEG_WRONG2' }, { label: '组', tag: 'CODE_SEG_WRONG2' }], ans: no }
        }[ask];
        return {
          stem: '图书馆的书架号 ' + code + ' 的编码规则是：前两位表示楼层，第 3、4 位表示区，第 5、6 位表示组，最后两位表示序号。' + Q.q,
          steps: [
            { id: 'seg', tier: 1, type: 'choice', prompt: '这个书架号一共分成几段信息？',
              answer: 1,
              options: opts(rng, tools.shuffle,
                { label: '4 段', tag: null },
                [{ label: '2 段', tag: 'CODE_SEG_WRONG2' },
                 { label: '3 段', tag: 'CODE_SEG_WRONG2' }]),
              hint: '楼层、区、组、序号 —— 四段。', teach: ['按题目给的规则一段一段分。'] },
            { id: 'final', tier: 0, type: 'choice', prompt: Q.q,
              answer: 1,
              options: opts(rng, tools.shuffle, { label: Q.right, tag: null }, Q.wrong),
              hint: '数一数你要看的位是第几位。', teach: ['按规则：' + code + ' 里这一段表示' + Q.right + '（是 ' + Q.ans + '）。'] }
          ],
          facts: { kind: 'shelf-code', code: code, ask: ask, value: Q.ans, expect: 1 }
        };
      }
    };
  };

  // 14. 三角尺拼角反向题
  FAMILIES.makeAngleReverse = function (spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var tools = spec._tools;
        var impossible = tools.shuffle(rng, [100, 110, 125, 140])[0];
        var possible = tools.shuffle(rng, [75, 105, 135, 150])[0];
        return {
          stem: '用一副三角尺（30°、45°、60°、90°），下面哪个角画不出来？',
          steps: [
            { id: 'list', tier: 1, type: 'choice', prompt: '一副三角尺有哪几个角？',
              answer: 1,
              options: opts(rng, tools.shuffle,
                { label: '30°、45°、60°、90°', tag: null },
                [{ label: '30°、60°、90°、120°', tag: 'CANNOT_MAKE' },
                 { label: '45°、90°、135°、180°', tag: 'CANNOT_MAKE' }]),
              hint: '一副是两块：一块 30-60-90，一块 45-45-90。', teach: ['四个角：30°、45°、60°、90°。'] },
            { id: 'final', tier: 0, type: 'choice', prompt: '哪个角画不出来？',
              answer: 1,
              options: opts(rng, tools.shuffle,
                { label: impossible + '°', tag: null },
                [{ label: possible + '°', tag: 'MAKEABLE_MISSED' },
                 { label: '15°', tag: 'MAKEABLE_MISSED' }]),
              hint: '把两个角加一加或减一减，看能不能凑出来。',
              teach: ['能拼出的角是几个角相加减的结果：15°、75°、105°、120°、135°、150°、180°',
                impossible + '° 凑不出来，所以画不出来。'] }
          ],
          facts: { kind: 'make-angle-reverse', impossible: impossible, possible: possible, expect: 1 }
        };
      }
    };
  };

  // ====================== 第三批：复习重点里的高频易错 ======================
  // 题型刻意不只做选择题：填空写数、判断对错、选择、解决问题都有，
  // 和真实卷子的题型对得上，孩子换着法儿练才不会只认一种问法。

  // 16. 数位与计数单位
  FAMILIES.placeValue = function (spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var tools = spec._tools;
        var mode = spec.mode || 'value';

        if (mode === 'value') {
          var places = [
            { place: '千万位', unit: '千万' },
            { place: '百万位', unit: '百万' },
            { place: '十万位', unit: '十万' },
            { place: '万位', unit: '万' },
            { place: '千位', unit: '千' }
          ];
          var pi = tools.pickInt(rng, 0, 4);
          var p = places[pi];
          var digit = tools.pickInt(rng, 2, 9);
          var arr = [0, 0, 0, 0, 0, 0, 0, 0];
          arr[pi] = digit;
          if (pi === 0) arr[0] = digit;
          else arr[0] = tools.pickInt(rng, 3, 9);
          var num = arr.join('');
          var prevUnit = pi > 0 ? places[pi - 1].unit : '亿';
          var nextUnit = pi < 4 ? places[pi + 1].unit : '百';
          var correct = digit + ' 个' + p.unit;
          var wrongs = [
            { label: digit + ' 个' + prevUnit, tag: 'DIGIT_VALUE_WRONG' },
            { label: digit + ' 个' + nextUnit, tag: 'DIGIT_VALUE_WRONG' },
            { label: digit + ' 个' + p.place, tag: 'PLACE_UNIT_CONFUSE' }
          ];
          return {
            stem: '在 ' + num + ' 中，数字 ' + digit + ' 在' + p.place + '上，它表示（　　）。',
            steps: [
              {
                id: 'concept', tier: 1, type: 'choice',
                prompt: '“' + p.place + '”和“' + p.unit + '”有什么不同？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: '“' + p.place + '”是数位，“' + p.unit + '”是计数单位', tag: null },
                  [{ label: '“' + p.place + '”是计数单位，“' + p.unit + '”是数位', tag: 'PLACE_UNIT_CONFUSE' },
                   { label: '两个是一回事，只是叫法不同', tag: 'PLACE_UNIT_CONFUSE' }]),
                hint: '带“位”字的是位置，不带“位”字的是计数单位。',
                teach: ['“' + p.place + '”是数位（位置），“' + p.unit + '”是计数单位']
              },
              {
                id: 'final', tier: 0, type: 'choice',
                prompt: '它表示下面哪一个？',
                answer: 1,
                options: opts(rng, tools.shuffle, { label: correct, tag: null }, wrongs),
                hint: '先看它在哪一位，再想这一位的计数单位是什么。',
                teach: [num + ' 里 ' + digit + ' 在' + p.place + '，这一位的计数单位是' + p.unit,
                  '所以 ' + digit + ' 表示 ' + correct]
              }
            ],
            facts: { kind: 'place-value', num: Number(num), place: p.place, unit: p.unit, digit: digit, expect: 1 }
          };
        }

        if (mode === 'judge') {
          var cases = [
            { text: '“十万位”是数位，“十万”是计数单位；100000 里的 1 就在十万位上。', ok: true, tag: 'PLACE_UNIT_CONFUSE' },
            { text: '在 300000 中，数字 3 所在的“十万位”是计数单位。', ok: false, tag: 'PLACE_UNIT_CONFUSE' },
            { text: '数位和计数单位是一回事：1000 里的 1 在千位上，表示 1 个千，所以“千位”就是“千”。', ok: false, tag: 'PLACE_UNIT_CONFUSE' },
            { text: '“千万位”是数位，它对应的计数单位是“千万”；10000000 里的 1 就在千万位上。', ok: true, tag: 'PLACE_UNIT_CONFUSE' }
          ];
          var cs = tools.shuffle(rng, cases)[0];
          var ans = cs.ok ? 1 : 2;
          var optsJ = cs.ok
            ? [{ value: 1, label: '对', tag: null }, { value: 2, label: '错', tag: cs.tag }]
            : [{ value: 1, label: '对', tag: cs.tag }, { value: 2, label: '错', tag: null }];
          return {
            stem: cs.text + '（判断对错）',
            steps: [
              {
                id: 'concept', tier: 1, type: 'choice',
                prompt: '数位和计数单位，哪一个表示“位置”？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: '数位', tag: null },
                  [{ label: '计数单位', tag: 'PLACE_UNIT_CONFUSE' },
                   { label: '两个都表示位置', tag: 'PLACE_UNIT_CONFUSE' }]),
                hint: '数位是位置，计数单位是数。',
                teach: ['“个位、十位、十万位”这些带“位”的是数位（位置）', '“一、十、十万”这些是计数单位（数）']
              },
              {
                id: 'final', tier: 0, type: 'choice',
                prompt: '这句话对吗？',
                answer: ans,
                options: tools.shuffle(rng, optsJ),
                hint: '带“位”字的是位置，不带“位”字的是计数单位。',
                teach: cs.ok
                  ? ['这句话说对了：带“位”字的是数位，不带“位”字的是计数单位']
                  : ['这句话说错了：“十万位”是数位，“十万”才是计数单位', '说位置带“位”，说几个几不带“位”']
              }
            ],
            facts: { kind: 'place-unit-judge', expect: ans }
          };
        }

        if (mode === 'read-place') {
          var list = [
            { place: '万位', idx: 5 }, { place: '十万位', idx: 6 },
            { place: '百万位', idx: 7 }, { place: '千万位', idx: 8 }, { place: '亿位', idx: 9 }
          ];
          var item = tools.shuffle(rng, list)[0];
          return {
            stem: '在数位顺序表中，从右边起，第（　　）位是' + item.place + '？（个位是第 1 位）',
            steps: [
              {
                id: 'order', tier: 1, type: 'choice',
                prompt: '数位顺序应该从哪边开始数？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: '从右边（个位）往左数', tag: null },
                  [{ label: '从左边往右数', tag: 'PLACE_ORDER_WRONG' },
                   { label: '从中间往两边数', tag: 'PLACE_ORDER_WRONG' }]),
                hint: '个位在最右边，越往左数位越高。',
                teach: ['数位顺序从右往左：个位、十位、百位、千位、万位……']
              },
              {
                id: 'final', tier: 0, type: 'number',
                prompt: '从右边起，第几位是' + item.place + '？',
                answer: item.idx,
                distractors: safeDistractors(item.idx,
                  [{ value: item.idx - 1, tag: 'PLACE_ORDER_WRONG' }, { value: item.idx + 1, tag: 'PLACE_ORDER_WRONG' }],
                  [item.idx - 2, item.idx + 2, item.idx + 3, item.idx - 3]),
                hint: '从个位开始一位一位往左数。',
                teach: ['从右边起：个位第 1 位、十位第 2 位、百位第 3 位……', item.place + '是第 ' + item.idx + ' 位']
              }
            ],
            facts: { kind: 'place-read', place: item.place, idx: item.idx, expect: item.idx }
          };
        }

        if (mode === 'build') {
          var hi = tools.pickInt(rng, 3, 7);
          var lo = tools.pickInt(rng, 2, 9);
          var correctNum = hi * 10000000 + lo * 100000;
          var w1 = hi * 10000000 + lo * 1000000;   // 放到了百万位
          var w2 = hi * 10000000 + lo * 10000;     // 放到了万位
          var w3 = hi * 1000000 + lo * 10000;      // 少了最高位那一位
          return {
            stem: '一个八位数，最高位上是 ' + hi + '，十万位上是 ' + lo + '，其余各位上都是 0。这个数是（　　）。',
            steps: [
              {
                id: 'top', tier: 1, type: 'number',
                prompt: '这个数的最高位是第几位（从右边数）？',
                answer: 8,
                distractors: [{ value: 7, tag: 'PLACE_ORDER_WRONG' }, { value: 9, tag: 'PLACE_ORDER_WRONG' }],
                hint: '八位数最高位是千万位，千万位是从右边数第几位？',
                teach: ['八位数最高位是千万位', '从右边数：千万位是第 8 位']
              },
              {
                id: 'final', tier: 0, type: 'choice',
                prompt: '这个数是多少？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: String(correctNum), tag: null },
                  [{ label: String(w1), tag: 'DIGIT_VALUE_WRONG' },
                   { label: String(w2), tag: 'DIGIT_VALUE_WRONG' },
                   { label: String(w3), tag: 'PLACE_ORDER_WRONG' }]),
                hint: '先写最高位上的数，再对着数位顺序表一位一位补 0。',
                teach: ['千万位写 ' + hi + '，十万位写 ' + lo + '，其余各位都是 0',
                  '所以这个数是 ' + correctNum]
              }
            ],
            facts: { kind: 'place-build', num: correctNum, expect: 1 }
          };
        }

        // 理论上到不了这里；默认回退到 value 模式会更好，但保留 throw 让错误当场暴露
        throw new Error('placeValue: 未知 mode ' + mode);
      }
    };
  };

  // 17. 组合图形面积：去掉一部分求剩余
  FAMILIES.comboArea = function (spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var tools = spec._tools;
        var mode = spec.mode || 'cut';

        if (mode === 'cut') {
          var a = tools.pickInt(rng, 10, 18), b = tools.pickInt(rng, 6, 12);
          if (a === b) b += 1;
          var c = tools.pickInt(rng, 2, 5), d = tools.pickInt(rng, 2, 4);
          var total = a * b, cut = c * d, ans = total - cut;
          return {
            stem: '一块长 ' + a + ' 米、宽 ' + b + ' 米的长方形菜地，中间修了一个长 ' + c + ' 米、宽 ' + d + ' 米的长方形水池。剩下的菜地面积是多少平方米？',
            steps: [
              {
                id: 'total', tier: 1, type: 'number',
                prompt: '菜地的总面积是多少平方米？',
                answer: total,
                distractors: safeDistractors(total,
                  [{ value: 2 * (a + b), tag: 'AREA_PERIMETER' }, { value: a + b, tag: 'AREA_PERIMETER' }],
                  [total + 1, total + 2, total + 3]),
                hint: '长方形面积 = 长 × 宽。',
                teach: [a + ' × ' + b + ' = ' + total + '（平方米）']
              },
              {
                id: 'final', tier: 0, type: 'number',
                prompt: '剩下的菜地面积是多少平方米？',
                answer: ans,
                distractors: safeDistractors(ans,
                  [{ value: total + cut, tag: 'COMBO_ADD_NOT_SUB' },
                   { value: total, tag: 'COMBO_PART_WRONG' },
                   { value: cut, tag: 'COMBO_PART_WRONG' }],
                  [ans + 2, ans + 10, total + cut + 1, cut + 1]),
                hint: '用总面积减去水池的面积，不是加。',
                teach: ['水池面积：' + c + ' × ' + d + ' = ' + cut + '（平方米）',
                  '剩下：' + total + ' − ' + cut + ' = ' + ans + '（平方米）']
              }
            ],
            facts: { kind: 'combo-area', mode: 'cut', a: a, b: b, c: c, d: d, total: total, cut: cut, expect: ans }
          };
        }

        if (mode === 'corner') {
          var a2 = tools.pickInt(rng, 8, 14), b2 = tools.pickInt(rng, 5, 10);
          if (a2 === b2) a2 += 1;
          var s = tools.pickInt(rng, 2, 4);
          var total2 = a2 * b2, cut2 = s * s, ans2 = total2 - cut2;
          return {
            stem: '一张长方形纸长 ' + a2 + ' 分米、宽 ' + b2 + ' 分米，从它的一端剪去一个边长 ' + s + ' 分米的正方形。剩下的面积是多少平方分米？',
            steps: [
              {
                id: 'cut', tier: 1, type: 'number',
                prompt: '剪去的正方形面积是多少平方分米？',
                answer: cut2,
                distractors: safeDistractors(cut2,
                  [{ value: s * 4, tag: 'AREA_PERIMETER' }, { value: s * 2, tag: 'COMBO_PART_WRONG' }],
                  [cut2 + 1, cut2 + 2, cut2 + 3]),
                hint: '正方形的面积 = 边长 × 边长。',
                teach: [s + ' × ' + s + ' = ' + cut2 + '（平方分米）']
              },
              {
                id: 'final', tier: 0, type: 'number',
                prompt: '剩下的面积是多少平方分米？',
                answer: ans2,
                distractors: safeDistractors(ans2,
                  [{ value: total2 + cut2, tag: 'COMBO_ADD_NOT_SUB' },
                   { value: total2, tag: 'COMBO_PART_WRONG' },
                   { value: cut2, tag: 'COMBO_PART_WRONG' }],
                  [ans2 + 2, ans2 + 6, total2 + cut2 + 1, cut2 + 1]),
                hint: '用整张纸的面积减去剪去那一块的面积。',
                teach: ['整张纸面积：' + a2 + ' × ' + b2 + ' = ' + total2 + '（平方分米）',
                  '剩下：' + total2 + ' − ' + cut2 + ' = ' + ans2 + '（平方分米）']
              }
            ],
            facts: { kind: 'combo-area', mode: 'corner', a: a2, b: b2, s: s, total: total2, cut: cut2, expect: ans2 }
          };
        }

        if (mode === 'four') {
          var a3 = tools.pickInt(rng, 14, 20), b3 = tools.pickInt(rng, 9, 14);
          var s3 = tools.pickInt(rng, 2, 4);
          var total3 = a3 * b3, one3 = s3 * s3, cut3 = one3 * 4, ans3 = total3 - cut3;
          return {
            stem: '一张长方形铁皮长 ' + a3 + ' 厘米、宽 ' + b3 + ' 厘米，从四个角各剪去一个边长 ' + s3 + ' 厘米的正方形。剩下的铁皮面积是多少平方厘米？',
            steps: [
              {
                id: 'cut', tier: 1, type: 'number',
                prompt: '四个角一共剪去多少平方厘米？',
                answer: cut3,
                distractors: safeDistractors(cut3,
                  [{ value: one3, tag: 'COMBO_PART_WRONG' }, { value: s3 * 4, tag: 'AREA_PERIMETER' }],
                  [cut3 + 1, cut3 + s3, cut3 + 4]),
                hint: '先算一个角的小正方形面积，再乘角的个数。',
                teach: ['一个角：' + s3 + ' × ' + s3 + ' = ' + one3 + '（平方厘米）',
                  '四个角：' + one3 + ' × 4 = ' + cut3 + '（平方厘米）']
              },
              {
                id: 'final', tier: 0, type: 'number',
                prompt: '剩下的铁皮面积是多少平方厘米？',
                answer: ans3,
                distractors: safeDistractors(ans3,
                  [{ value: total3 - one3, tag: 'COMBO_PART_WRONG' },
                   { value: total3 + cut3, tag: 'COMBO_ADD_NOT_SUB' },
                   { value: total3, tag: 'COMBO_PART_WRONG' }],
                  [ans3 + 2, ans3 + 8, total3 - one3 - 1, total3 + 1]),
                hint: '用整张铁皮的面积减去四个角的总面积。',
                teach: ['整张铁皮：' + a3 + ' × ' + b3 + ' = ' + total3 + '（平方厘米）',
                  total3 + ' − ' + cut3 + ' = ' + ans3 + '（平方厘米）']
              }
            ],
            facts: { kind: 'combo-area', mode: 'four', a: a3, b: b3, s: s3, total: total3, cut: cut3, expect: ans3 }
          };
        }

        if (mode === 'maxsquare') {
          var a4 = tools.pickInt(rng, 7, 12), b4 = tools.pickInt(rng, 4, 8);
          while (a4 === b4 || a4 === 2 * b4) { a4 = tools.pickInt(rng, 7, 12); b4 = tools.pickInt(rng, 4, 8); }
          var rem4 = (a4 - b4) * b4;
          var variants = [
            { text: '从长 ' + a4 + ' 厘米、宽 ' + b4 + ' 厘米的长方形纸上剪去一个最大的正方形，剩下的面积是 ' + rem4 + ' 平方厘米。', ok: true },
            { text: '从长 ' + a4 + ' 厘米、宽 ' + b4 + ' 厘米的长方形纸上剪去一个最大的正方形，这个正方形的边长是 ' + a4 + ' 厘米。', ok: false },
            { text: '从长 ' + a4 + ' 厘米、宽 ' + b4 + ' 厘米的长方形纸上剪去一个最大的正方形，剩下的面积是 ' + ((a4 - b4) * (a4 - b4)) + ' 平方厘米。', ok: false }
          ];
          var v = tools.shuffle(rng, variants)[0];
          var ans4 = v.ok ? 1 : 2;
          var tag4 = v.ok ? 'COMBO_PART_WRONG' : (v.text.indexOf('边长是') >= 0 ? 'COMBO_PART_WRONG' : 'COMBO_PART_WRONG');
          var opts4 = v.ok
            ? [{ value: 1, label: '对', tag: null }, { value: 2, label: '错', tag: tag4 }]
            : [{ value: 1, label: '对', tag: tag4 }, { value: 2, label: '错', tag: null }];
          return {
            stem: v.text + '（判断对错）',
            steps: [
              {
                id: 'side', tier: 1, type: 'choice',
                prompt: '从长方形里剪一个最大的正方形，边长由谁决定？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: '由短边（宽）决定', tag: null },
                  [{ label: '由长边决定', tag: 'COMBO_PART_WRONG' },
                   { label: '由长和宽加起来决定', tag: 'COMBO_PART_WRONG' }]),
                hint: '正方形四条边一样长，边长不能超过长方形的宽。',
                teach: ['最大的正方形边长 = 长方形的宽（短边）',
                  '剩下的是一个长 ' + b4 + ' 厘米、宽 ' + (a4 - b4) + ' 厘米的小长方形']
              },
              {
                id: 'final', tier: 0, type: 'choice',
                prompt: '这句话对吗？',
                answer: ans4,
                options: tools.shuffle(rng, opts4),
                hint: '先想最大的正方形边长是多少，再算剩下部分的面积。',
                teach: ['最大的正方形边长是 ' + b4 + ' 厘米，面积是 ' + (b4 * b4) + ' 平方厘米',
                  '剩下部分：' + a4 * b4 + ' − ' + b4 * b4 + ' = ' + rem4 + '（平方厘米）',
                  '它其实是一个长 ' + b4 + ' 厘米、宽 ' + (a4 - b4) + ' 厘米的长方形']
              }
            ],
            facts: { kind: 'combo-area', mode: 'maxsquare-judge', a: a4, b: b4, rem: rem4, expect: ans4 }
          };
        }

        if (mode === 'choose') {
          var a5 = tools.pickInt(rng, 7, 12), b5 = tools.pickInt(rng, 3, 7);
          while (a5 === b5 || a5 === 2 * b5) { a5 = tools.pickInt(rng, 7, 12); b5 = tools.pickInt(rng, 3, 7); }
          var rem5 = (a5 - b5) * b5;
          var sq5 = (a5 - b5) * (a5 - b5);
          var wrongA = sq5 === rem5 ? rem5 + 1 : sq5;
          return {
            stem: '从长 ' + a5 + ' 厘米、宽 ' + b5 + ' 厘米的长方形纸上剪去一个最大的正方形，剩下部分的面积是多少平方厘米？',
            steps: [
              {
                id: 'side', tier: 1, type: 'number',
                prompt: '剪去的最大正方形边长是多少厘米？',
                answer: b5,
                distractors: safeDistractors(b5,
                  [{ value: a5, tag: 'COMBO_PART_WRONG' }, { value: a5 - b5, tag: 'COMBO_PART_WRONG' }],
                  [b5 + 1, b5 + 2, b5 + 3]),
                hint: '最大的正方形边长不能超过长方形的宽。',
                teach: ['最大的正方形边长 = 长方形的宽 = ' + b5 + ' 厘米']
              },
              {
                id: 'final', tier: 0, type: 'choice',
                prompt: '剩下部分的面积是多少平方厘米？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: rem5 + ' 平方厘米', tag: null },
                  [{ label: wrongA + ' 平方厘米', tag: 'COMBO_PART_WRONG' },
                   { label: (a5 * b5) + ' 平方厘米', tag: 'COMBO_PART_WRONG' },
                   { label: (2 * (a5 - b5 + b5)) + ' 平方厘米', tag: 'AREA_PERIMETER' }]),
                hint: '先用总面积减去剪去的正方形面积，再看剩下的长方形长和宽各是多少。',
                teach: ['整张纸：' + a5 + ' × ' + b5 + ' = ' + (a5 * b5) + '（平方厘米）',
                  '剪去：' + b5 + ' × ' + b5 + ' = ' + (b5 * b5) + '（平方厘米）',
                  '剩下：' + (a5 * b5) + ' − ' + (b5 * b5) + ' = ' + rem5 + '（平方厘米）']
              }
            ],
            facts: { kind: 'combo-area', mode: 'choose', a: a5, b: b5, rem: rem5, expect: 1 }
          };
        }

        throw new Error('comboArea: 未知 mode ' + mode);
      }
    };
  };

  // 18. 面积单位的正确使用
  FAMILIES.areaUnitGap = function (spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var tools = spec._tools;
        var mode = spec.mode || 'choice-unit';

        if (mode === 'choice-unit') {
          var a = tools.pickInt(rng, 4, 9), b = tools.pickInt(rng, 3, 7);
          while (a === b || a * b === 2 * (a + b)) { b = tools.pickInt(rng, 3, 7); }
          var area = a * b, per = 2 * (a + b);
          return {
            stem: '一个长方形长 ' + a + ' 厘米、宽 ' + b + ' 厘米，它的面积是（　　）。',
            steps: [
              {
                id: 'unit', tier: 1, type: 'choice',
                prompt: '面积单位应该怎么写？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: '平方厘米', tag: null },
                  [{ label: '厘米', tag: 'AREA_UNIT_SQUARE_LOST' },
                   { label: '厘米乘厘米', tag: 'AREA_UNIT_SQUARE_LOST' }]),
                hint: '面积是“面”的大小，长度单位前面要加“平方”。',
                teach: ['长度单位是厘米，面积单位是平方厘米']
              },
              {
                id: 'final', tier: 0, type: 'choice',
                prompt: '它的面积是下面哪一个？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: area + ' 平方厘米', tag: null },
                  [{ label: area + ' 厘米', tag: 'AREA_UNIT_SQUARE_LOST' },
                   { label: per + ' 厘米', tag: 'AREA_PERIMETER' },
                   { label: (a + b) + ' 平方厘米', tag: 'COMBO_PART_WRONG' }]),
                hint: '先算长 × 宽，再给单位带上“平方”。',
                teach: [a + ' × ' + b + ' = ' + area, '面积单位是平方厘米，所以是 ' + area + ' 平方厘米']
              }
            ],
            facts: { kind: 'area-unit-gap', mode: 'choice-unit', a: a, b: b, area: area, expect: 1 }
          };
        }

        if (mode === 'judge') {
          var cases = [
            { text: '边长 1 厘米的正方形，面积是 1 平方厘米；面积单位不能写成厘米、分米、米。', ok: true, tag: 'AREA_UNIT_SQUARE_LOST' },
            { text: '一块手帕的面积是 4 平方分米，也可以写成 4 分米。', ok: false, tag: 'AREA_UNIT_SQUARE_LOST' },
            { text: '边长 1 分米的正方形，面积是 1 平方分米。', ok: true, tag: 'AREA_UNIT_SQUARE_LOST' },
            { text: '教室的面积大约是 48 平方厘米。', ok: false, tag: 'UNIT_CHOICE_WRONG' }
          ];
          var cs = tools.shuffle(rng, cases)[0];
          var ans = cs.ok ? 1 : 2;
          var optsJ = cs.ok
            ? [{ value: 1, label: '对', tag: null }, { value: 2, label: '错', tag: cs.tag }]
            : [{ value: 1, label: '对', tag: cs.tag }, { value: 2, label: '错', tag: null }];
          return {
            stem: cs.text + '（判断对错）',
            steps: [
              {
                id: 'unit', tier: 1, type: 'choice',
                prompt: '“平方厘米”和“厘米”有什么不同？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: '平方厘米是面积单位，厘米是长度单位', tag: null },
                  [{ label: '两个是同一个单位', tag: 'AREA_UNIT_SQUARE_LOST' },
                   { label: '厘米是面积单位', tag: 'AREA_UNIT_SQUARE_LOST' }]),
                hint: '面积用面积单位，长度用长度单位，别混着写。',
                teach: ['面积单位：平方厘米、平方分米、平方米', '长度单位：厘米、分米、米']
              },
              {
                id: 'final', tier: 0, type: 'choice',
                prompt: '这句话对吗？',
                answer: ans,
                options: tools.shuffle(rng, optsJ),
                hint: '面积用面积单位，长度用长度单位，还要看大小合不合适。',
                teach: cs.ok
                  ? ['这句话说对了：面积单位要带“平方”，长度单位不带']
                  : ['这句话说错了：面积的单位必须带“平方”，不能写成厘米、分米、米', '选单位还要看东西多大：手帕用平方分米，教室用平方米']
              }
            ],
            facts: { kind: 'area-unit-gap', mode: 'judge', expect: ans }
          };
        }

        if (mode === 'reverse') {
          var w = tools.pickInt(rng, 3, 9), l = tools.pickInt(rng, 5, 12);
          var area2 = l * w;
          return {
            stem: '一块长方形桌面的面积是 ' + area2 + ' 平方分米，长是 ' + l + ' 分米。它的宽是多少分米？',
            steps: [
              {
                id: 'method', tier: 1, type: 'choice',
                prompt: '已知面积和长，求宽用什么方法？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: '面积 ÷ 长', tag: null },
                  [{ label: '面积 × 长', tag: 'DIV_MUL_REVERSE' },
                   { label: '长 ÷ 面积', tag: 'DIV_MUL_REVERSE' }]),
                hint: '面积 = 长 × 宽，反过来求宽就用除法。',
                teach: ['长 × 宽 = 面积，所以 宽 = 面积 ÷ 长']
              },
              {
                id: 'final', tier: 0, type: 'number',
                prompt: '宽是多少分米？',
                answer: w,
                distractors: safeDistractors(w,
                  [{ value: area2 - l, tag: 'RELATION_REVERSE' }, { value: area2 * l, tag: 'DIV_MUL_REVERSE' }],
                  [w + 1, w + 2, w + 3, l + 1]),
                hint: '用面积除以长。',
                teach: [area2 + ' ÷ ' + l + ' = ' + w + '（分米）', '面积单位是平方分米，宽是长度，单位是分米']
              }
            ],
            facts: { kind: 'area-unit-gap', mode: 'reverse', l: l, w: w, area: area2, expect: w }
          };
        }

        if (mode === 'mixunit') {
          var l2 = tools.pickInt(rng, 4, 9);
          var wCm = tools.pickInt(rng, 3, 9) * 10;
          while (wCm === l2 * 10) wCm = tools.pickInt(rng, 3, 9) * 10;
          var wDm = wCm / 10;
          var areaDm = l2 * wDm;
          var rawMul = l2 * wCm;
          var cmAsDm = (l2 * 10) * wCm;
          var perMix = 2 * (l2 * 10 + wCm);
          return {
            stem: '一个长方形的长是 ' + l2 + ' 分米，宽是 ' + wCm + ' 厘米。它的面积是多少平方分米？',
            steps: [
              {
                id: 'convert', tier: 1, type: 'number',
                prompt: '宽 ' + wCm + ' 厘米 = 多少分米？',
                answer: wDm,
                distractors: safeDistractors(wDm,
                  [{ value: wCm * 10, tag: 'UNIT_CONVERT_DIR' }, { value: wCm, tag: 'UNIT_MISMATCH' }],
                  [wDm + 1, wDm + 2, wDm + 3]),
                hint: '厘米换分米要除以进率十。',
                teach: ['1 分米 = 10 厘米', wCm + ' 厘米 = ' + wDm + ' 分米']
              },
              {
                id: 'final', tier: 0, type: 'choice',
                prompt: '它的面积是多少平方分米？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: areaDm + ' 平方分米', tag: null },
                  [{ label: rawMul + ' 平方分米', tag: 'UNIT_MISMATCH' },
                   { label: cmAsDm + ' 平方分米', tag: 'AREA_UNIT_RATE' },
                   { label: perMix + ' 平方分米', tag: 'AREA_PERIMETER' }]),
                hint: '先把长和宽换成同一种单位，再算长 × 宽。',
                teach: [wCm + ' 厘米 = ' + wDm + ' 分米', l2 + ' × ' + wDm + ' = ' + areaDm + '（平方分米）']
              }
            ],
            facts: { kind: 'area-unit-gap', mode: 'mixunit', l: l2, wCm: wCm, expect: 1 }
          };
        }

        if (mode === 'perimtoarea') {
          var side = tools.pickInt(rng, 5, 9);
          while (side === 4) side = tools.pickInt(rng, 5, 9);
          var per2 = side * 4, area3 = side * side;
          return {
            stem: '用一根 ' + per2 + ' 厘米长的铁丝正好围成一个正方形。这个正方形的面积是多少平方厘米？',
            steps: [
              {
                id: 'side', tier: 1, type: 'number',
                prompt: '这个正方形的边长是多少厘米？',
                answer: side,
                distractors: safeDistractors(side,
                  [{ value: per2, tag: 'AREA_PERIMETER' }, { value: per2 / 2, tag: 'COMBO_PART_WRONG' }],
                  [side + 1, side + 2, side + 3]),
                hint: '正方形的周长 = 边长 × 4，反过来用周长 ÷ 4 求边长。',
                teach: [per2 + ' ÷ 4 = ' + side + '（厘米）']
              },
              {
                id: 'final', tier: 0, type: 'choice',
                prompt: '这个正方形的面积是多少平方厘米？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: area3 + ' 平方厘米', tag: null },
                  [{ label: per2 + ' 平方厘米', tag: 'AREA_PERIMETER' },
                   { label: (side * 2) + ' 平方厘米', tag: 'SIDE_SQUARE_CONFUSE' },
                   { label: per2 * 2 + ' 平方厘米', tag: 'AREA_PERIMETER' }]),
                hint: '先求边长，再用边长 × 边长求面积。',
                teach: ['边长：' + per2 + ' ÷ 4 = ' + side + '（厘米）',
                  '面积：' + side + ' × ' + side + ' = ' + area3 + '（平方厘米）']
              }
            ],
            facts: { kind: 'area-unit-gap', mode: 'perimtoarea', side: side, per: per2, expect: 1 }
          };
        }

        throw new Error('areaUnitGap: 未知 mode ' + mode);
      }
    };
  };

  // 19. 估算：估大还是估小
  FAMILIES.estimateDir = function (spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var tools = spec._tools;
        var mode = spec.mode || 'dir';

        if (mode === 'dir') {
          var prices = [42, 43, 44, 46, 47, 48, 49, 52, 53, 54, 56, 57, 58];
          var price = tools.shuffle(rng, prices)[0];
          var qty = tools.pickInt(rng, 4, 7);
          var over = Math.ceil(price / 10) * 10;
          var under = Math.floor(price / 10) * 10;
          var costEst = over * qty;
          var underCost = under * qty;
          var overBig = over + 10;
          var bigCost = overBig * qty;
          var budget = costEst + tools.pickInt(rng, 5, 25);
          return {
            stem: '妈妈带了 ' + budget + ' 元，要买 ' + qty + ' 千克苹果，每千克 ' + price + ' 元。她想判断钱一定够，应该怎样估？',
            steps: [
              {
                id: 'dir', tier: 1, type: 'choice',
                prompt: '要证明钱一定够，单价应该往大估还是往小估？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: '往大估', tag: null },
                  [{ label: '往小估', tag: 'EST_DIR_LOW' },
                   { label: '估大估小都行', tag: 'EST_JUDGE_WRONG' }]),
                hint: '估大了都够，实际花的只会更少，就一定够。',
                teach: ['往大估都够，实际一定够', '往小估算出来的钱比实际少，不能证明够']
              },
              {
                id: 'final', tier: 0, type: 'choice',
                prompt: '下面哪种想法正确？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: '把 ' + price + ' 往大估成 ' + over + '，' + over + ' 乘 ' + qty + ' 得 ' + costEst + ' 元，不超过 ' + budget + ' 元，所以一定够', tag: null },
                  [{ label: '把 ' + price + ' 往小估成 ' + under + '，得 ' + underCost + ' 元，比 ' + budget + ' 元少，所以一定够', tag: 'EST_DIR_LOW' },
                   { label: '把 ' + price + ' 往大估成 ' + overBig + '，得 ' + bigCost + ' 元，比 ' + budget + ' 元多，所以不够', tag: 'EST_JUDGE_WRONG' }]),
                hint: '先看往哪边估，再拿估出来的钱和带的钱比。',
                teach: [price + ' 往大估成 ' + over + '：' + over + ' × ' + qty + ' = ' + costEst + '（元）',
                  costEst + ' 不超过 ' + budget + '，往大估都够，实际一定够']
              }
            ],
            facts: { kind: 'estimate-dir', mode: 'dir', price: price, qty: qty, budget: budget, over: over, expect: 1 }
          };
        }

        if (mode === 'fill') {
          var p2 = tools.pickInt(rng, 42, 58);
          while (p2 % 10 === 0) p2 = tools.pickInt(rng, 42, 58);
          var q2 = tools.pickInt(rng, 4, 8);
          var over2 = Math.ceil(p2 / 10) * 10;
          var under2 = Math.floor(p2 / 10) * 10;
          var est2 = over2 * q2;
          var exact2 = p2 * q2;
          var budget2 = est2 + tools.pickInt(rng, 5, 30);
          return {
            stem: '学校买 ' + q2 + ' 个足球，每个 ' + p2 + ' 元，带了 ' + budget2 + ' 元。要判断钱一定够，把每个足球的价钱往大估成整十数，' + q2 + ' 个一共大约多少元？',
            steps: [
              {
                id: 'round', tier: 1, type: 'choice',
                prompt: '把 ' + p2 + ' 往大估，应该看成哪个整十数？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: over2 + '', tag: null },
                  [{ label: under2 + '', tag: 'ROUND_WRONG' },
                   { label: (over2 + 10) + '', tag: 'ROUND_WRONG' }]),
                hint: '往大估就往上看，最接近且比它大的整十数。',
                teach: [p2 + ' 往大估成 ' + over2]
              },
              {
                id: 'final', tier: 0, type: 'number',
                prompt: q2 + ' 个足球大约多少元？',
                answer: est2,
                distractors: safeDistractors(est2,
                  [{ value: exact2, tag: 'EXACT_NOT_ESTIMATE' }, { value: under2 * q2, tag: 'ROUND_WRONG' }],
                  [est2 + q2, est2 + 10, est2 - 10, under2 * q2 + q2]),
                hint: '用凑整后的整十数去乘个数。',
                teach: [p2 + ' ≈ ' + over2, over2 + ' × ' + q2 + ' = ' + est2 + '（元）']
              }
            ],
            facts: { kind: 'estimate-dir', mode: 'fill', price: p2, qty: q2, budget: budget2, expect: est2 }
          };
        }

        if (mode === 'judge') {
          var cases = [
            { text: '买 6 个足球，每个 58 元：把单价往小估成 50 元，估出来的钱比带的少，就能说明钱一定够。', ok: false, tag: 'EST_DIR_LOW' },
            { text: '买 6 个足球，每个 58 元：把单价往大估成 60 元，往大估后仍不超过带的钱，实际一定够。', ok: true, tag: 'EST_DIR_LOW' },
            { text: '估算 48 乘 32 时，只要把其中一个数凑成整十数就可以了。', ok: false, tag: 'HALF_ROUNDED' },
            { text: '把 49 往大估成 50，买 8 袋带 400 元：50 乘 8 等于 400，不超过 400，所以钱一定够。', ok: true, tag: 'EST_DIR_LOW' }
          ];
          var cs = tools.shuffle(rng, cases)[0];
          var ans = cs.ok ? 1 : 2;
          var optsJ = cs.ok
            ? [{ value: 1, label: '对', tag: null }, { value: 2, label: '错', tag: cs.tag }]
            : [{ value: 1, label: '对', tag: cs.tag }, { value: 2, label: '错', tag: null }];
          return {
            stem: cs.text + '（判断对错）',
            steps: [
              {
                id: 'why', tier: 1, type: 'choice',
                prompt: '判断钱“一定够”，为什么要把单价往大估？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: '往大估都不超过带的钱，实际更少，就一定够', tag: null },
                  [{ label: '往大估是为了算得更准', tag: 'EXACT_NOT_ESTIMATE' },
                   { label: '往大估和往小估效果一样', tag: 'EST_JUDGE_WRONG' }]),
                hint: '估大了够，实际花的比估的少，当然够。',
                teach: ['往大估后仍不超过带的钱，实际一定够', '往小估算出来少，不能证明钱够']
              },
              {
                id: 'final', tier: 0, type: 'choice',
                prompt: '这句话对吗？',
                answer: ans,
                options: tools.shuffle(rng, optsJ),
                hint: '往大估仍不超过才是一定够；往小估不能证明。',
                teach: cs.ok
                  ? ['这句话说对了：往大估后都不超过带的钱，实际一定够']
                  : ['这句话说错了：往小估算出来的钱只会比实际少，不能证明钱够', '要证明够，应该往大估；往大估都不超过，才是一定够']
              }
            ],
            facts: { kind: 'estimate-dir', mode: 'judge', expect: ans }
          };
        }

        if (mode === 'cover') {
          var priceList = [48, 49, 58, 59, 68, 69];
          var pr = tools.shuffle(rng, priceList)[0];
          var q3 = tools.pickInt(rng, 5, 9);
          var over3 = Math.ceil(pr / 10) * 10;
          var under3 = Math.floor(pr / 10) * 10;
          var est3 = over3 * q3;
          var budget3 = est3;
          var underCost3 = under3 * q3;
          return {
            stem: '每袋大米 ' + pr + ' 元，买 ' + q3 + ' 袋，带了 ' + budget3 + ' 元。要判断钱够不够，下面哪种想法正确？',
            steps: [
              {
                id: 'equal', tier: 1, type: 'choice',
                prompt: '带的钱正好等于“往大估”算出来的钱，能说明什么？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: '往大估都不超过带的钱，实际一定够', tag: null },
                  [{ label: '实际一定不够', tag: 'EST_JUDGE_WRONG' },
                   { label: '实际刚好把钱花光', tag: 'EST_JUDGE_WRONG' }]),
                hint: '估大了都只是刚好，实际每袋更便宜，花得更少。',
                teach: ['往大估后都没超过带的钱，实际一定够', '实际花的钱比估出来的少，不会花光']
              },
              {
                id: 'final', tier: 0, type: 'choice',
                prompt: '下面哪种想法正确？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: '把 ' + pr + ' 往大估成 ' + over3 + '，' + over3 + ' 乘 ' + q3 + ' 得 ' + est3 + '，不超过 ' + budget3 + '，所以一定够', tag: null },
                  [{ label: '把 ' + pr + ' 往小估成 ' + under3 + '，得 ' + underCost3 + '，比 ' + budget3 + ' 少，所以一定够', tag: 'EST_DIR_LOW' },
                   { label: '把 ' + pr + ' 往大估成 ' + over3 + '，得 ' + est3 + '，正好等于 ' + budget3 + '，所以实际把钱花光了', tag: 'EST_JUDGE_WRONG' }]),
                hint: '往大估都够，实际更少，一定够。',
                teach: [pr + ' 往大估成 ' + over3 + '：' + over3 + ' × ' + q3 + ' = ' + est3 + '（元），没超过 ' + budget3 + ' 元',
                  '往大估都够，实际每袋 ' + pr + ' 元，花得更少，一定够']
              }
            ],
            facts: { kind: 'estimate-dir', mode: 'cover', price: pr, qty: q3, budget: budget3, expect: 1 }
          };
        }

        if (mode === 'reason') {
          return {
            stem: '每张桌子 68 元，学校要买 3 张，带了 210 元。小明把 68 往大估成 70，算出 70 乘 3 得 210，说：“正好 210 元，所以钱一定够。”他这样想对吗？',
            steps: [
              {
                id: 'over', tier: 1, type: 'choice',
                prompt: '小明把 68 往大估成 70，估出来的 210 元比实际花的钱多还是少？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: '比实际多（往大估了）', tag: null },
                  [{ label: '比实际少', tag: 'EST_DIR_LOW' },
                   { label: '和实际一样多', tag: 'EST_JUDGE_WRONG' }]),
                hint: '把单价往大估，算出来的钱只会比实际多。',
                teach: ['68 往大估成 70，算出来的 210 元是往大估的结果，比实际花的钱多']
              },
              {
                id: 'final', tier: 0, type: 'choice',
                prompt: '下面说法正确的是？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: '钱一定够：往大估也只要 210 元，实际每张 68 元，花得更少', tag: null },
                  [{ label: '不够：正好 210 元会花光', tag: 'EST_JUDGE_WRONG' },
                   { label: '无法判断够不够', tag: 'EST_JUDGE_WRONG' }]),
                hint: '往大估都没超过带的钱，实际只会更少。',
                teach: ['往大估：70 × 3 = 210（元），不超过带的 210 元', '实际：68 × 3 = 204（元），比 210 元少', '所以钱一定够，还会剩下 6 元']
              }
            ],
            facts: { kind: 'estimate-dir', mode: 'reason', expect: 1 }
          };
        }

        throw new Error('estimateDir: 未知 mode ' + mode);
      }
    };
  };

  // 20. 质量单位与从小量推算大量（综合实践·节约一粒米）
  FAMILIES.mass = function (spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var tools = spec._tools;
        var mode = spec.mode || 'g';

        if (mode === 'g') {
          var n = tools.pickInt(rng, 2, 9);
          var ans = n * 1000;
          return {
            stem: n + ' 千克 =（　　）克',
            steps: [
              {
                id: 'rate', tier: 1, type: 'choice',
                prompt: '1 千克等于多少克？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: '1000 克', tag: null },
                  [{ label: '100 克', tag: 'MASS_RATE' },
                   { label: '10 克', tag: 'MASS_RATE' }]),
                hint: '千克和克之间的进率是一千。',
                teach: ['1 千克 = 1000 克']
              },
              {
                id: 'final', tier: 0, type: 'number',
                prompt: n + ' 千克是多少克？',
                answer: ans,
                distractors: safeDistractors(ans,
                  [{ value: n * 100, tag: 'MASS_RATE' }, { value: n * 10, tag: 'MASS_RATE' }],
                  [ans + 100, ans + 10, ans - 100]),
                hint: '千克换克，乘进率一千。',
                teach: [n + ' × 1000 = ' + ans + '（克）']
              }
            ],
            facts: { kind: 'mass', mode: 'g', n: n, expect: ans }
          };
        }

        if (mode === 'kg') {
          var n2 = tools.pickInt(rng, 2, 9);
          var kg = n2 * 1000;
          return {
            stem: '一头大象重 ' + n2 + ' 吨，也就是（　　）千克。',
            steps: [
              {
                id: 'rate', tier: 1, type: 'choice',
                prompt: '1 吨等于多少千克？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: '1000 千克', tag: null },
                  [{ label: '100 千克', tag: 'MASS_RATE' },
                   { label: '10 千克', tag: 'MASS_RATE' }]),
                hint: '吨和千克之间的进率是一千。',
                teach: ['1 吨 = 1000 千克']
              },
              {
                id: 'final', tier: 0, type: 'choice',
                prompt: '也就是多少千克？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: kg + ' 千克', tag: null },
                  [{ label: (n2 * 100) + ' 千克', tag: 'MASS_RATE' },
                   { label: (n2 * 10) + ' 千克', tag: 'MASS_RATE' }]),
                hint: '吨换千克，乘进率一千。',
                teach: [n2 + ' × 1000 = ' + kg + '（千克）']
              }
            ],
            facts: { kind: 'mass', mode: 'kg', n: n2, expect: 1 }
          };
        }

        if (mode === 'small') {
          var factor = tools.pickInt(rng, 20, 90);
          var target = 100 * factor;
          var per = 2;
          var grams = factor * per;
          return {
            stem: '100 粒大米大约重 2 克。照这样计算，' + target + ' 粒大米大约重（　　）克。',
            steps: [
              {
                id: 'factor', tier: 1, type: 'number',
                prompt: target + ' 粒里面有几个 100 粒？',
                answer: factor,
                distractors: safeDistractors(factor,
                  [{ value: factor * 10, tag: 'SMALL_TO_BIG' }, { value: factor / 10, tag: 'SMALL_TO_BIG' }],
                  [factor + 1, factor + 2, factor + 10]),
                hint: '看大量里包含几个小份，用除法。',
                teach: [target + ' ÷ 100 = ' + factor]
              },
              {
                id: 'final', tier: 0, type: 'number',
                prompt: target + ' 粒大米大约重多少克？',
                answer: grams,
                distractors: safeDistractors(grams,
                  [{ value: per, tag: 'SMALL_TO_BIG' }, { value: grams * 10, tag: 'SMALL_TO_BIG' }, { value: factor, tag: 'SMALL_TO_BIG' }],
                  [grams + 2, grams + 10, grams - 2]),
                hint: '先算出有几个小份，再乘每份的克数。',
                teach: [target + ' ÷ 100 = ' + factor, factor + ' × 2 = ' + grams + '（克）']
              }
            ],
            facts: { kind: 'mass', mode: 'small', target: target, factor: factor, expect: grams }
          };
        }

        if (mode === 'rice') {
          return {
            stem: '100 粒大米大约重 2 克。照这样计算，1 亿粒大米大约重（　　）吨。',
            steps: [
              {
                id: 'factor', tier: 1, type: 'number',
                prompt: '1 亿粒里面有几个 100 粒？',
                answer: 1000000,
                distractors: safeDistractors(1000000,
                  [{ value: 100000, tag: 'SMALL_TO_BIG' }, { value: 10000000, tag: 'SMALL_TO_BIG' }],
                  [600000, 1200000, 900000]),
                hint: '一亿除以一百，去掉末尾两个 0。',
                teach: ['1 亿 = 100000000', '100000000 ÷ 100 = 1000000（个）']
              },
              {
                id: 'final', tier: 0, type: 'number',
                prompt: '1 亿粒大米大约重多少吨？',
                answer: 2,
                distractors: safeDistractors(2,
                  [{ value: 2000000, tag: 'MASS_UNIT_MIX' }, { value: 2000, tag: 'MASS_UNIT_MIX' }, { value: 200, tag: 'SMALL_TO_BIG' }],
                  [3, 4, 5, 20, 20000]),
                hint: '先算出一共有多少克，再换算成千克、吨。',
                teach: ['1000000 × 2 = 2000000（克）', '2000000 克 = 2000 千克 = 2 吨']
              }
            ],
            facts: { kind: 'mass', mode: 'rice', expect: 2 }
          };
        }

        if (mode === 'tofu') {
          var pairs = [
            { t: 2, k: 8, ans: 250 }, { t: 3, k: 5, ans: 600 },
            { t: 4, k: 8, ans: 500 }, { t: 2, k: 4, ans: 500 }
          ];
          var pr = tools.shuffle(rng, pairs)[0];
          var kg2 = pr.t * 1000;
          var ans2 = pr.ans;
          return {
            stem: '1 千克黄豆能发 ' + pr.k + ' 千克豆芽。要发 ' + pr.t + ' 吨豆芽，需要多少千克黄豆？',
            steps: [
              {
                id: 'convert', tier: 1, type: 'number',
                prompt: pr.t + ' 吨 = 多少千克？',
                answer: kg2,
                distractors: safeDistractors(kg2,
                  [{ value: pr.t * 100, tag: 'MASS_RATE' }, { value: pr.t * 10, tag: 'MASS_RATE' }],
                  [kg2 + 100, kg2 + 10, kg2 - 100]),
                hint: '吨换千克，乘进率一千。',
                teach: [pr.t + ' × 1000 = ' + kg2 + '（千克）']
              },
              {
                id: 'final', tier: 0, type: 'choice',
                prompt: '需要多少千克黄豆？',
                answer: 1,
                options: opts(rng, tools.shuffle,
                  { label: ans2 + ' 千克', tag: null },
                  [{ label: (pr.t * pr.k) + ' 千克', tag: 'MASS_UNIT_MIX' },
                   { label: (kg2 * pr.k) + ' 千克', tag: 'DIV_MUL_REVERSE' }]),
                hint: '先统一成千克，再看豆芽总重量里包含几份每千克黄豆发的量。',
                teach: [pr.t + ' 吨 = ' + kg2 + ' 千克', kg2 + ' ÷ ' + pr.k + ' = ' + ans2 + '（千克）']
              }
            ],
            facts: { kind: 'mass', mode: 'tofu', expect: 1 }
          };
        }

        throw new Error('mass: 未知 mode ' + mode);
      }
    };
  };

  // ---- 通用"说理"家族：给需要挑战档的知识点补一道要讲道理的题 ----
  // spec 提供：stem / step1(prompt,right,wrongs,hint,teach) / final(prompt,right,wrongs,hint,teach)
  // 这类题的答案不是算出来的，是要把道理说清楚 —— 天然属于挑战档。
  FAMILIES.reason = function (spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var tools = spec._tools;
        var s1 = spec.step1, fn = spec.final;
        return {
          stem: spec.stem,
          steps: [
            {
              id: 'think', tier: 1, type: 'choice', prompt: s1.prompt,
              answer: 1,
              options: opts(rng, tools.shuffle, { label: s1.right, tag: null }, s1.wrongs),
              hint: s1.hint, teach: s1.teach
            },
            {
              id: 'final', tier: 0, type: 'choice', prompt: fn.prompt,
              answer: 1,
              options: opts(rng, tools.shuffle, { label: fn.right, tag: null }, fn.wrongs),
              hint: fn.hint, teach: fn.teach
            }
          ],
          facts: { kind: 'reason', expect: 1 }
        };
      }
    };
  };

  // ---- 挑战档说理题的数据表 ----
  // key 对应 add() 时传的 hardReason。这里写的是"要讲道理"的两步题，
  // 不是把基础题换个数字 —— 难度必须名副其实。
  var HARD_REASONS = {
    'perimeter-scale': {
      stem: '一个正方形的边长扩大到原来的 2 倍，它的周长会怎样？',
      step1: { prompt: '正方形的周长怎么算？', right: '边长 × 4',
        wrongs: [{ label: '边长 × 边长', tag: 'PERIM_AS_AREA' }, { label: '边长 + 4', tag: 'PERIM_HALF' }],
        hint: '周长是绕一圈，四条边一样长。', teach: ['正方形周长 = 边长 × 4'] },
      final: { prompt: '边长扩大 2 倍，周长扩大到原来的几倍？', right: '2 倍',
        wrongs: [{ label: '4 倍', tag: 'SCALE_LINEAR' }, { label: '不变', tag: 'SCALE_LINEAR' }],
        hint: '把边长乘 2，再乘 4 —— 和原来的（边长×4）比一比。',
        teach: ['周长 = 边长 × 4，边长扩大 2 倍，周长也只扩大 2 倍', '注意：面积才会扩大 4 倍，别弄混'] }
    },
    'perimeter-same-shape': {
      stem: '用 20 厘米长的铁丝围长方形：一种围成长 9 厘米、宽 1 厘米，另一种围成长 6 厘米、宽 4 厘米。两个长方形的周长一样吗？',
      step1: { prompt: '两根铁丝一样长，围出来的周长会怎样？', right: '一样长，都是 20 厘米',
        wrongs: [{ label: '第一个更长', tag: 'PERIM_HALF' }, { label: '第二个更长', tag: 'PERIM_AS_AREA' }],
        hint: '周长就是铁丝的长度。', teach: ['两根铁丝都是 20 厘米，周长当然都是 20 厘米。'] },
      final: { prompt: '（9+1）×2 和（6+4）×2 各是多少？', right: '都是 20 厘米',
        wrongs: [{ label: '分别是 10 和 20', tag: 'PERIM_HALF' }, { label: '分别是 9 和 20', tag: 'PERIM_AS_AREA' }],
        hint: '别忘乘 2。', teach: ['（9+1）×2=20，（6+4）×2=20', '形状不同，周长可以一样。'] }
    },
    'double-pick': {
      stem: '复式条形统计图里，男生组：语文 90、数学 85；女生组：语文 88、数学 92。想知道"哪一组数学更好"，该看哪些直条？',
      step1: { prompt: '复式图里怎么找到数学那两条？', right: '看图例找到男生、女生，再看横轴上的"数学"',
        wrongs: [{ label: '只看最高的那根', tag: 'LEGEND_MISS' }, { label: '把语文的也一起比', tag: 'CELL_LEGEND' }],
        hint: '横轴是科目，图例是男/女。', teach: ['先定科目（数学），再比两组。'] },
      final: { prompt: '哪一组数学更好？', right: '女生组（92 > 85）',
        wrongs: [{ label: '男生组（90 > 88）', tag: 'COMPARE_WRONG' }, { label: '两组一样', tag: 'COMPARE_WRONG' }],
        hint: '只比数学：85 和 92。', teach: ['男生数学 85，女生数学 92', '92 > 85，女生组数学更好。'] }
    },
    'relation-reverse': {
      stem: '一本笔记本 6 元，买 4 本一共 24 元。已知总价 24 元、单价 6 元，求数量该用什么方法？',
      step1: { prompt: '总价、单价、数量，要求数量就是求什么？', right: '求 24 里有几个 6',
        wrongs: [{ label: '求 6 个 24 是多少', tag: 'RELATION_REVERSE2' }, { label: '求 24 加 6', tag: 'RELATION_REVERSE2' }],
        hint: '数量就是"里面有几个"。', teach: ['总价 ÷ 单价 = 数量'] },
      final: { prompt: '正确的算式是哪个？', right: '24 ÷ 6 = 4',
        wrongs: [{ label: '24 × 6', tag: 'RELATION_REVERSE2' }, { label: '24 − 6', tag: 'TABLE_ROLE' }],
        hint: '知道总数和每份，求份数用除法。', teach: ['24 ÷ 6 = 4（本）'] }
    },
    'relation-mixed': {
      stem: '一辆车每小时行 60 千米，要行 300 千米。它和另一辆每小时 50 千米的车走同样的路，哪辆用的时间少？为什么？',
      step1: { prompt: '路程一样，速度和时间是什么关系？', right: '速度越快，用的时间越少',
        wrongs: [{ label: '速度越快，时间越多', tag: 'RELATION_REVERSE2' }, { label: '速度和时间没关系', tag: 'RELATION_REVERSE2' }],
        hint: '路程 = 速度 × 时间，路程不变时想想。', teach: ['同样的路，开得快就到得早。'] },
      final: { prompt: '哪辆车用的时间少？', right: '每小时 60 千米的车',
        wrongs: [{ label: '每小时 50 千米的车', tag: 'RELATION_REVERSE2' }, { label: '两辆一样多', tag: 'TABLE_ROLE' }],
        hint: '60 比 50 大。', teach: ['300 ÷ 60 = 5 小时，300 ÷ 50 = 6 小时', '5 < 6，所以速度快的用时少。'] }
    },
    'double-compare': {
      stem: '复式条形统计图里，男生组一根直条到 15，女生组到 12。想知道男生比女生多多少，应该怎么做？',
      step1: { prompt: '复式图里两根直条分别代表什么？', right: '看图例，一根是男生、一根是女生',
        wrongs: [{ label: '两根都代表男生', tag: 'LEGEND_MISS' }, { label: '随便哪根都行', tag: 'LEGEND_MISS' }],
        hint: '复式图必须先看图例。', teach: ['图例告诉你每种直条代表谁。'] },
      final: { prompt: '男生比女生多多少？', right: '15 − 12 = 3',
        wrongs: [{ label: '15 + 12 = 27', tag: 'COMPARE_WRONG' }, { label: '12 − 15', tag: 'COMPARE_WRONG' }],
        hint: '求"多多少"用大数减小数。', teach: ['男生 15，女生 12', '15 − 12 = 3（人）'] }
    },
    'protractor-scale': {
      stem: '量角器上一边对着 0 刻度，另一边同时指着 40° 和 140° 两个数。这个角是 40° 还是 140°？怎么判断？',
      step1: { prompt: '该读哪一个数，由什么决定？', right: '看角的一条边对着哪一圈的 0',
        wrongs: [{ label: '随便读一个都行', tag: 'PROTRACTOR_SCALE' }, { label: '读大的那个', tag: 'PROTRACTOR_SCALE' }],
        hint: '量角器有内外两圈数。', teach: ['从对准 0 的那一圈开始读。'] },
      final: { prompt: '如果一条边对着内圈的 0，另一边指 40° 和 140°，这个角是多少？', right: '40°',
        wrongs: [{ label: '140°', tag: 'PROTRACTOR_SCALE' }, { label: '100°', tag: 'PROTRACTOR_SCALE' }],
        hint: '对着内圈 0 就读内圈的数。', teach: ['从内圈 0 读到 40，所以是 40°'] }
    },
    'protractor-obtuse': {
      stem: '一个角的一条边对着量角器外圈的 0，另一边指着 70° 和 110°。这个角是钝角还是锐角？',
      step1: { prompt: '钝角比直角大还是小？', right: '钝角比 90° 大、比 180° 小',
        wrongs: [{ label: '钝角比 90° 小', tag: 'TYPE_REVERSE' }, { label: '钝角就是 90°', tag: 'RIGHT_CONFUSE' }],
        hint: '先想清楚钝角的范围。', teach: ['锐角 < 90°，钝角在 90° 和 180° 之间。'] },
      final: { prompt: '这个钝角是多少度？', right: '110°',
        wrongs: [{ label: '70°', tag: 'PROTRACTOR_SCALE' }, { label: '180°', tag: 'PROTRACTOR_SCALE' }],
        hint: '钝角要大于 90°，70° 是锐角。', teach: ['对着外圈 0 读外圈：110°', '110° > 90°，是钝角，符合条件。'] }
    },
    'group-zero': {
      stem: '用 0、0、0、2、3、5、8 组成七位数。小明组出 2000358，小红说读出来只读一个"零"，谁说得对？',
      step1: { prompt: '2000358 分级后怎么写？', right: '200 | 0358',
        wrongs: [{ label: '20 | 00358', tag: 'ZERO_READ_MISS' }, { label: '2000 | 358', tag: 'ZERO_READ_MISS' }],
        hint: '从右往左每四位分一级。', teach: ['2000358 = 200 万 0358'] },
      final: { prompt: '这个数读出来读几个"零"？', right: '只读一个零',
        wrongs: [{ label: '读三个零', tag: 'ZERO_READ_MISS' }, { label: '一个零都不读', tag: 'ZERO_READ_MISS' }],
        hint: '万级末尾的 0 不读，个级开头连续的 0 只读一个。',
        teach: ['200 万 0358 读作"二百万零三百五十八"', '只读一个"零"。'] }
    },
    'group-nearest': {
      stem: '用 0、0、0、2、3、5、8 组成七位数。要组成最接近 300 万的数，最高位应该放几？',
      step1: { prompt: '最接近 300 万的数，最高位该是什么？', right: '放 2，然后后面尽量大',
        wrongs: [{ label: '放 3，后面尽量小', tag: 'ZERO_READ_MISS' }, { label: '放 8', tag: 'LEADING_ZERO' }],
        hint: '比 300 万小一点、又尽可能接近，才最接近。', teach: ['放 3 会超过 300 万；放 2 可以从下面逼近。'] },
      final: { prompt: '最接近 300 万的数是哪个？', right: '2853000',
        wrongs: [{ label: '3000258', tag: 'ZERO_READ_MISS' }, { label: '2000358', tag: 'ZERO_READ_MISS' }],
        hint: '2 开头，后面从大到小排，就最接近 300 万。',
        teach: ['2 开头，剩下 8、5、3、0、0、0 从大到小排：2853000', '它与 3000000 只差 147000。'] }
    },
    'vertical-which': {
      stem: '小强算 306 × 24，结果是 7344。老师说他错在"中间的 0"，他可能怎么错的？',
      step1: { prompt: '306 中间的 0 在竖式里要不要乘？', right: '要乘，0 乘 24 得 0，占住这一位',
        wrongs: [{ label: '0 不用乘，直接跳过', tag: 'VERTICAL_ZERO' }, { label: '0 乘 24 得 24', tag: 'VERTICAL_ZERO' }],
        hint: '0 和任何数相乘都得 0。', teach: ['中间的 0 也要乘，结果是 0，但不能跳过不写。'] },
      final: { prompt: '如果他直接跳过 0，错在哪一步？', right: '把 306 当成 36 来乘了',
        wrongs: [{ label: '把 306 当成 360 来乘了', tag: 'VERTICAL_ZERO' }, { label: '数位没对齐', tag: 'VERTICAL_ALIGN' }],
        hint: '跳过中间的 0，就少了一位数。', teach: ['跳过 0 等于把 306 当成 36，结果当然错了。'] }
    },
    'code-segment': {
      stem: '书架号 03050247 的规则：前两位楼层、第 3-4 位区、第 5-6 位组、最后两位序号。这本书在 3 楼 5 区 2 组 47 号，对吗？',
      step1: { prompt: '第 5-6 位是哪两位？', right: '02，表示 2 组',
        wrongs: [{ label: '05，表示 5 组', tag: 'CODE_SEG_WRONG2' }, { label: '47，表示 47 组', tag: 'CODE_SEG_WRONG2' }],
        hint: '一段一段数：03 | 05 | 02 | 47。', teach: ['03050247 = 03 楼 | 05 区 | 02 组 | 47 号'] },
      final: { prompt: '"3 楼 5 区 2 组 47 号"这个说法对吗？', right: '对',
        wrongs: [{ label: '错，应该是 3 楼 2 区 5 组', tag: 'CODE_SEG_WRONG2' }, { label: '错，序号不是 47', tag: 'CODE_SEG_WRONG2' }],
        hint: '按段读一遍核对。', teach: ['03=3 楼，05=5 区，02=2 组，47=47 号', '说法完全正确。'] }
    },
    'place-unit-reason': {
      stem: '小马虎说：“在 40805000 中，4 表示 4 个千万，8 表示 8 个万。”他说得对吗？',
      step1: { prompt: '40805000 中的 8 在哪一位？', right: '十万位',
        wrongs: [{ label: '万位', tag: 'DIGIT_VALUE_WRONG' }, { label: '百万位', tag: 'DIGIT_VALUE_WRONG' }],
        hint: '从右往左每四位分一级，再看 8 落在哪一位。',
        teach: ['4080 5000 分级：万级是 4080，从右数第三位是十万位'] },
      final: { prompt: '小马虎的说法对吗？', right: '不对：8 在十万位，表示 8 个十万',
        wrongs: [{ label: '对：4 和 8 都表示对了', tag: 'DIGIT_VALUE_WRONG' }, { label: '不对：8 表示 8 个百万', tag: 'DIGIT_VALUE_WRONG' }],
        hint: '先看 8 在哪一位，再看这一位的计数单位是什么。',
        teach: ['4 在千万位，表示 4 个千万，这个说对了', '8 在十万位，表示 8 个十万，不是 8 个万', '所以小马虎说得不对'] }
    }
  };

  // ====================== 安装 ======================
  // tools 需要 { pickInt, shuffle }（来自 templates.js 闭包）
  function install(tools) {
    var specList = [];
    function add(family, id, kp, difficulty, shape, method, extra) {
      var s = {
        family: FAMILIES[family], id: id, kp: kp,
        difficulty: difficulty, shape: shape, method: method,
        _tools: tools
      };
      if (extra) Object.keys(extra).forEach(function (k) { s[k] = extra[k]; });
      // 带 hardReason 的转说理家族 —— 挑战档必须是真两步题，不能只是换数字
      if (s.hardReason && HARD_REASONS[s.hardReason]) {
        var hr = HARD_REASONS[s.hardReason];
        s.family = FAMILIES.reason;
        s.stem = hr.stem; s.step1 = hr.step1; s.final = hr.final;
      }
      specList.push(s);
    }

    // 图形
    add('rectPerimeter', 'T-0605-A', 'M4A-06-05', 0.30, '长方形周长', 'M-PERIMETER');
    add('rectPerimeter', 'T-0605-B', 'M4A-06-05', 0.50, '已知周长求宽', 'M-PERIMETER', { askSide: true });
    add('perimAreaCompare', 'T-0606-A', 'M4A-06-06', 0.55, '周长与面积比较（判断）', 'M-PERIM_AREA');
    add('equalPerimDiffArea', 'T-0606-B', 'M4A-06-06', 0.60, '周长相等面积不等（判断）', 'M-PERIM_AREA');
    add('areaScale', 'T-0606-C', 'M4A-06-06', 0.60, '长不变宽扩大面积变化', 'M-PERIM_AREA');
    add('protractor', 'T-0205-A', 'M4A-02-05', 0.45, '量角器读数', 'M-PROTRACTOR');
    add('makeAngleReverse', 'T-0204-Rev', 'M4A-02-04', 0.62, '三角尺拼角反向', 'M-MAKEANGLE2');

    // 数量关系
    add('relationFill', 'T-0504-A', 'M4A-05-04', 0.35, '总价关系式', 'M-RELATION', { isPrice: true });
    add('relationFill', 'T-0504-B', 'M4A-05-04', 0.35, '路程关系式', 'M-RELATION', { isPrice: false });
    add('speedRead', 'T-0504-C', 'M4A-05-04', 0.45, '速度写法与读法', 'M-RELATION');
    add('tableFill', 'T-0504-D', 'M4A-05-04', 0.55, '填表（单价数量总价）', 'M-TABLE', { isPrice: true });
    add('tableFill', 'T-0504-E', 'M4A-05-04', 0.55, '填表（速度时间路程）', 'M-TABLE', { isPrice: false });

    // 统计
    add('doubleBar', 'T-0702-A', 'M4A-07-02', 0.45, '复式统计图图例', 'M-STAT', { question: 'legend' });
    add('doubleBar', 'T-0702-B', 'M4A-07-02', 0.50, '纵轴刻度', 'M-STAT', { question: 'axis' });
    add('statParts', 'T-0702-C', 'M4A-07-02', 0.40, '统计图组成部分', 'M-STAT');

    // 数与运算
    add('groupNumber', 'T-0107-A', 'M4A-01-07', 0.40, '组最大七位数', 'M-GROUPNUM', { wantMax: true });
    add('groupNumber', 'T-0107-B', 'M4A-01-07', 0.40, '组最小七位数', 'M-GROUPNUM', { wantMax: false });
    add('verticalFind', 'T-0407-A', 'M4A-04-07', 0.40, '竖式找错（对位）', 'M-VERTICAL', { errorKind: 'align' });
    add('verticalFind', 'T-0407-B', 'M4A-04-07', 0.58, '竖式找错（中间的0）', 'M-VERTICAL', { errorKind: 'zero' });
    add('verticalFind', 'T-0407-C', 'M4A-04-07', 0.58, '竖式找错（进位）', 'M-VERTICAL', { errorKind: 'carry' });

    // 编码
    add('shelfCode', 'T-0802-A', 'M4A-08-02', 0.40, '书架号编码', 'M-CODE2', { ask: 'zone' });
    add('shelfCode', 'T-0802-B', 'M4A-08-02', 0.50, '书架号楼层', 'M-CODE2', { ask: 'floor' });
    add('shelfCode', 'T-0802-C', 'M4A-08-02', 0.50, '书架号序号', 'M-CODE2', { ask: 'no' });
    add('shelfCode', 'T-0802-D', 'M4A-08-02', 0.62, '书架号组', 'M-CODE2', { ask: 'group' });

    // ---- 补基础档：没练过的孩子进场也有题做 ----
    add('rectPerimeter', 'T-0605-C', 'M4A-06-05', 0.38, '正方形周长', 'M-PERIMETER');
    add('perimAreaCompare', 'T-0606-D', 'M4A-06-06', 0.38, '周长面积单位辨析（判断）', 'M-PERIM_AREA');
    add('protractor', 'T-0205-B', 'M4A-02-05', 0.40, '量角器读数（整十度）', 'M-PROTRACTOR');
    add('statParts', 'T-0702-D', 'M4A-07-02', 0.38, '统计图标题', 'M-STAT');
    add('speedRead', 'T-0504-F', 'M4A-05-04', 0.40, '速度写法', 'M-RELATION');

    // ---- 补挑战档：要说理/要接两步的题（difficulty > 0.56）----
    add('rectPerimeter', 'T-0605-D', 'M4A-06-05', 0.62, '周长与边长的关系（说理）', 'M-PERIMETER', {
      hardReason: 'perimeter-scale'
    });
    add('rectPerimeter', 'T-0605-E', 'M4A-06-05', 0.66, '同周长不同形状（说理）', 'M-PERIMETER', {
      hardReason: 'perimeter-same-shape'
    });
    add('relationFill', 'T-0504-G', 'M4A-05-04', 0.62, '关系式反用（说理）', 'M-TABLE', { hardReason: 'relation-reverse' });
    add('relationFill', 'T-0504-H', 'M4A-05-04', 0.66, '混合数量关系（说理）', 'M-RELATION', { hardReason: 'relation-mixed' });
    add('doubleBar', 'T-0702-E', 'M4A-07-02', 0.62, '复式图读两组数据（说理）', 'M-STAT', { hardReason: 'double-compare' });
    add('doubleBar', 'T-0702-F', 'M4A-07-02', 0.66, '复式图选信息（说理）', 'M-STAT', { hardReason: 'double-pick' });
    add('protractor', 'T-0205-C', 'M4A-02-05', 0.62, '量角器读反数（说理）', 'M-PROTRACTOR', { hardReason: 'protractor-scale' });
    add('protractor', 'T-0205-D', 'M4A-02-05', 0.66, '钝角读数（说理）', 'M-PROTRACTOR', { hardReason: 'protractor-obtuse' });
    add('groupNumber', 'T-0107-C', 'M4A-01-07', 0.66, '组数读零（说理）', 'M-GROUPNUM', { hardReason: 'group-zero' });
    add('groupNumber', 'T-0107-D', 'M4A-01-07', 0.70, '组最接近某数（说理）', 'M-GROUPNUM', { hardReason: 'group-nearest' });
    add('verticalFind', 'T-0407-D', 'M4A-04-07', 0.66, '竖式错因判断（说理）', 'M-VERTICAL', { hardReason: 'vertical-which' });
    add('shelfCode', 'T-0802-E', 'M4A-08-02', 0.64, '编码按段推算（说理）', 'M-CODE2', { hardReason: 'code-segment' });

    // ---- 第三批：对着《必背知识点汇总》的高频易错补的 ----
    // 数位与计数单位
    add('placeValue', 'T-0108-A', 'M4A-01-08', 0.38, '数位上的数字表示几个几（选择）', 'M-PLACE-UNIT', { mode: 'value' });
    add('placeValue', 'T-0108-B', 'M4A-01-08', 0.40, '数位与计数单位辨析（判断）', 'M-PLACE-UNIT', { mode: 'judge' });
    add('placeValue', 'T-0108-C', 'M4A-01-08', 0.50, '从右边起第几位是某数位', 'M-PLACE-UNIT', { mode: 'read-place' });
    add('placeValue', 'T-0108-D', 'M4A-01-08', 0.60, '按数位组数（选择）', 'M-PLACE-UNIT', { mode: 'build' });
    add('placeValue', 'T-0108-E', 'M4A-01-08', 0.66, '数位意义说理', 'M-PLACE-UNIT', { hardReason: 'place-unit-reason' });

    // 组合图形面积
    add('comboArea', 'T-0607-A', 'M4A-06-07', 0.38, '去掉一部分求剩余面积', 'M-COMBO-AREA', { mode: 'cut' });
    add('comboArea', 'T-0607-B', 'M4A-06-07', 0.40, '剪去一角求剩余面积', 'M-COMBO-AREA', { mode: 'corner' });
    add('comboArea', 'T-0607-E', 'M4A-06-07', 0.50, '剪最大正方形求剩余（选择）', 'M-COMBO-AREA', { mode: 'choose' });
    add('comboArea', 'T-0607-C', 'M4A-06-07', 0.60, '四角各剪去正方形求剩余', 'M-COMBO-AREA', { mode: 'four' });
    add('comboArea', 'T-0607-D', 'M4A-06-07', 0.62, '剪最大正方形辨析（判断）', 'M-COMBO-AREA', { mode: 'maxsquare' });

    // 面积单位的正确使用
    add('areaUnitGap', 'T-0608-A', 'M4A-06-08', 0.38, '面积带平方单位（选择）', 'M-AREA-UNIT', { mode: 'choice-unit' });
    add('areaUnitGap', 'T-0608-B', 'M4A-06-08', 0.40, '面积单位与长度单位辨析（判断）', 'M-AREA-UNIT', { mode: 'judge' });
    add('areaUnitGap', 'T-0608-C', 'M4A-06-08', 0.50, '已知面积和长求宽', 'M-AREA-UNIT', { mode: 'reverse' });
    add('areaUnitGap', 'T-0608-D', 'M4A-06-08', 0.60, '长宽单位不同求面积', 'M-AREA-UNIT', { mode: 'mixunit' });
    add('areaUnitGap', 'T-0608-E', 'M4A-06-08', 0.64, '周长围成正方形求面积', 'M-AREA-UNIT', { mode: 'perimtoarea' });

    // 估算：估大与估小
    add('estimateDir', 'T-0408-A', 'M4A-04-08', 0.38, '判断钱够不够：往大估（选择）', 'M-ESTIMATE-DIR', { mode: 'dir' });
    add('estimateDir', 'T-0408-B', 'M4A-04-08', 0.40, '往大估算总价（填空）', 'M-ESTIMATE-DIR', { mode: 'fill' });
    add('estimateDir', 'T-0408-C', 'M4A-04-08', 0.50, '估算方向辨析（判断）', 'M-ESTIMATE-DIR', { mode: 'judge' });
    add('estimateDir', 'T-0408-D', 'M4A-04-08', 0.60, '带钱正好等于估大后的钱', 'M-ESTIMATE-DIR', { mode: 'cover' });
    add('estimateDir', 'T-0408-E', 'M4A-04-08', 0.66, '估大后正好够的说理', 'M-ESTIMATE-DIR', { mode: 'reason' });

    // 质量单位与从小量推算大量
    add('mass', 'T-0901-A', 'M4A-09-01', 0.36, '千克换克（填空）', 'M-MASS', { mode: 'g' });
    add('mass', 'T-0901-B', 'M4A-09-01', 0.40, '吨换千克（选择）', 'M-MASS', { mode: 'kg' });
    add('mass', 'T-0901-C', 'M4A-09-01', 0.50, '从小量推算大量（克）', 'M-MASS', { mode: 'small' });
    add('mass', 'T-0901-D', 'M4A-09-01', 0.62, '1 亿粒大米重多少吨', 'M-MASS', { mode: 'rice' });
    add('mass', 'T-0901-E', 'M4A-09-01', 0.66, '吨与千克换算后求份数', 'M-MASS', { mode: 'tofu' });

    return {
      ERROR_TAGS: ERROR_TAGS,
      METHODS: METHODS,
      KNOWLEDGE: KNOWLEDGE,
      SPECS: specList
    };
  }

  return { install: install, ERROR_TAGS: ERROR_TAGS, METHODS: METHODS, KNOWLEDGE: KNOWLEDGE };
});
