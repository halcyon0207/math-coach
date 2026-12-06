/*
 * 题目模板 —— 全部由程序生成，答案由程序算出（不经过大模型）
 *
 * 核心设计：干扰项 = 错因探针
 *  ------------------------------------------------------------------
 *  选项不是随机造的错数，而是按孩子真实的错误路径反推出来的。
 *  孩子选了哪个选项，系统就直接知道他想错了哪一步 ——
 *  不需要 OCR，不需要模型猜，错因是自证的。
 *
 *  所以：拿不准的干扰项不要硬凑。宁可有 3 个选项，也不要污染归因数据。
 *  ------------------------------------------------------------------
 *
 * 另一个设计：阶梯（scaffolding）
 *  每个模板把一道题拆成有先后顺序的步骤，每步的 tier 决定它在什么支架档位出现：
 *    tier 1 —— 辅助步骤（拆解思维，薄弱时才显示）
 *    tier 0 —— 核心步骤（永远显示）
 *  引擎按掌握度选择 scaffoldLevel：0 = 只问核心，1 = 核心+辅助，2 = 全部。
 *  这样"手机端输入难"和"难题不愿思考"两件事被同一个设计解决。
 */
(function (root, factory) {
  var deps = typeof module !== 'undefined' && module.exports
    ? { Knowledge: require('./knowledge.js'), Extend: require('./extend.js') }
    : { Knowledge: root.Knowledge, Extend: root.Extend };
  var mod = factory(deps.Knowledge, deps.Extend);
  if (typeof module !== 'undefined' && module.exports) module.exports = mod;
  else root.Templates = mod;
})(typeof self !== 'undefined' ? self : this, function (Knowledge, Extend) {
  'use strict';

  /* ============================ 错因标签 ============================ */
  // 这些标签是"计算不仔细"的完整分类。不要加"粗心"这种没法干预的词。
  var ERROR_TAGS = {
    ZERO_LOW: { label: '末尾的 0 数少了', advice: '因数末尾的 0 数量数少了，积就小了 10 倍。' },
    ZERO_HIGH: { label: '末尾的 0 数多了', advice: '因数末尾的 0 数量数多了，积就大了 10 倍。' },
    FORGOT_ZEROS: { label: '忘记补末尾的 0', advice: '前面有效部分算对了，但忘了把因数末尾的 0 补回去。' },
    CORE_CALC: { label: '有效部分算错', advice: '去掉 0 之后的那一步乘法就算错了，先把这个补上。' },
    ZERO_COUNT_LOW: { label: '末尾 0 的个数少数了', advice: '把两个因数末尾的 0 分别数一遍再加起来。' },
    ZERO_COUNT_HIGH: { label: '末尾 0 的个数多数了', advice: '把两个因数末尾的 0 分别数一遍再加起来。' },
    DIGIT_SHIFT: { label: '积的数位错了', advice: '乘 20 和乘 2 只差一个 0，乘数是几十，积的后面就要补一个 0。' },
    SPLIT_SUM: { label: '拆开之后合起来算错', advice: '两部分分别算对了，最后相加时出错。' },
    ROUND_WRONG: { label: '凑整凑错了', advice: '把因数看成最接近的整十数，看的是个位：个位是 1~4 往下看，6~9 往上看。' },
    EXACT_NOT_ESTIMATE: { label: '直接精算了，没有估算', advice: '估算题要求先把因数凑整再算，不用算出准确值。' },
    HALF_ROUNDED: { label: '只凑整了一个因数', advice: '两个因数都要凑整，只凑一个结果会偏。' },
    ESTIMATE_PRODUCT: { label: '整十数相乘算错', advice: '这一步是口算，先算有效数字，再数 0。' },
    // ---- 第四单元 因数中间有 0 的乘法 ----
    MID_ZERO_SKIP: { label: '把因数中间的 0 漏掉了', advice: '306 中间的 0 也要占着数位，每一位都要乘到，不能跳过去。' },
    // 教案《因数中间有 0 的乘法》点名的另一条：0×8 这一问，孩子会答成 8。
    // 这和"漏掉"是两种错法 —— 漏掉是要教"每一位都要乘"，这一条是要教"0 乘任何数都得 0"，
    // 讲错了话等于没讲，所以单独占一个标签。
    ZERO_TIMES_ANY: { label: '以为 0 乘几还得几', advice: '0 × 4 = 0，不是 4。0 和任何数相乘都还是 0，这一位上要写 0 占住位置。' },
    PART_NO_SHIFT: { label: '十位乘出来的没有错开一位', advice: '用十位去乘，结果末尾要补一个 0（也就是向左错开一位）再相加。' },
    PART_SUM: { label: '两部分相加算错了', advice: '个位乘出来的和十位乘出来的，最后要加起来 —— 这一步最容易错。' },
    // ---- 第一单元 万以上数的认识 ----
    UNIT_ZERO_FEW: { label: '去掉的 0 数少了', advice: '改写成"万"要去掉 4 个 0，改写成"亿"要去掉 8 个 0，去掉少了结果就偏大。' },
    UNIT_ZERO_MORE: { label: '去掉的 0 数多了', advice: '改写成"万"只去掉 4 个 0，改写成"亿"只去掉 8 个 0，去掉多了结果就偏小。' },
    NOT_REWRITTEN: { label: '照抄了原数，没有改写', advice: '改写要去掉末尾的 0，再换成"万"或"亿"作单位。' },
    ROUND_DIR: { label: '该舍的进了、该进的舍了', advice: '看的那一位是 0~4 就舍去，是 5~9 才进 1。' },
    WRONG_DIGIT: { label: '看的数位不对', advice: '省略哪一位后面的尾数，就看紧挨着它右边那一位，不是看更后面的。' },
    NOT_IN_UNIT: { label: '没有用"万"或"亿"作单位', advice: '题目问的是多少万（亿），答案只填"万"前面的那个数就行。' },
    // ---- 第二单元 角的度量（课本 P30—38）----
    // 每一条都对着同步资料《单元知识要点》里的"易错点 TOP 8"，不是拍脑袋想的
    FLAT_AS_OBTUSE: { label: '把平角当成了钝角', advice: '180° 是平角。钝角必须比 90° 大、又比 180° 小，180° 正好卡在边上，不属于钝角。' },
    OBTUSE_AS_FLAT: { label: '把钝角当成了平角', advice: '只有正好 180° 才是平角。比 180° 小的（哪怕 179°）都还是钝角。' },
    TYPE_REVERSE: { label: '锐角和钝角搞反了', advice: '比直角小的是锐角，比直角大又不到 180° 的是钝角 —— 先和直角比一比就不会反。' },
    RIGHT_CONFUSE: { label: '一律拿直角去套', advice: '只有方方正正、正好 90° 的才是直角。先比一比大小，再定名字。' },
    ROUND_FLAT_MIX: { label: '周角和平角搞混了', advice: '转半周是平角 180°，转一整圈才是周角 360°。' },
    ROUND_MISUSE: { label: '周角用错了', advice: '周角是 360°，是转了一整圈。一般只有说"转一圈"的时候才用得上。' },
    CMP_RIGHT_WRONG: { label: '和直角比错了', advice: '直角是 90°。把这个角和 90° 比一比：小、正好、还是大。' },
    WHOLE_ANGLE_WRONG: { label: '整角认错了', advice: '平角是 180°，周角是 360°。先看清楚这个整角到底是哪一个。' },
    ADD_NOT_SUB: { label: '该减的做成加法了', advice: '已知其中一块，求剩下的那一块 —— 要用整角减去已知的，不是加。' },
    SUB_CALC: { label: '减法算错了', advice: '整角减去已知角这一步算错了，再算一遍，可以拆成整十数来减。' },
    RELATION_WRONG: { label: '倍数关系记错了', advice: '1 周角 = 2 平角 = 4 直角（360 = 2×180 = 4×90）。记住这一串就够。' },
    EDGE_LENGTH_CONFUSE: { label: '以为边画得越长角就越大', advice: '角的大小只和两条边张开的程度有关，和边画得长不长没有关系。' },
    CANNOT_MAKE: { label: '这个角用一副三角尺拼不出来', advice: '一副三角尺只有 30°、45°、60°、90°，把它们相加或相减，能拼出的角是固定的几个。' },
    MAKEABLE_MISSED: { label: '能拼出的角被当成了拼不出来', advice: '能拼出的角一共七个：15°、75°、105°、120°、135°、150°、180°。两块尺各取一个角，加一加、减一减。' },
    COMBO_WRONG: { label: '拼法对不上这个角', advice: '把你选的那两个角加一加（或减一减），得数是不是题目问的角？' },
    TRI_CALC: { label: '两个角度数算错了', advice: '把两个角写在纸上对齐了再加减，别在心里硬记。' },
    // ---- 第三单元 相交与平行 ----
    INTERSECT_AS_PERP: { label: '以为相交就是垂直', advice: '两条直线相交不一定垂直 —— 只有相交成直角（90°）才叫互相垂直。先看夹角是多少度。' },
    PERP_NOT_RECOGNIZED: { label: '没认出直角', advice: '看到 90°（或者画着直角符号的那个角），这两条直线就是互相垂直。' },
    PARALLEL_AS_INTERSECT: { label: '把平行当成了相交', advice: '同一平面内、怎么延长都不相交的两条直线才叫互相平行。' },
    NOT_SAME_PLANE: { label: '忘了"同一平面内"这个前提', advice: '说"平行"必须加上"在同一平面内" —— 不在同一个平面里的两条直线，不相交也不算平行。' },
    DISTANCE_CONFUSE: { label: '把斜的线段当成了距离', advice: '点到直线的距离，是从这个点画到直线的**垂直**线段的长度，不是随便连一条斜线。' },
    // ---- 第五单元 常见的数量关系 ----
    RELATION_REVERSE: { label: '三个量的关系搞反了', advice: '单价 × 数量 = 总价；速度 × 时间 = 路程。知道其中两个求第三个，用除法而不是乘法。' },
    QUANTITY_WRONG: { label: '代错了量', advice: '先把"哪个是单价、哪个是数量"标出来，再套关系式，别看见两个数就相乘。' },
    UNIT_MISMATCH: { label: '单位没统一就计算', advice: '速度和时间的单位要对上：速度是"每分钟"就用分钟，是"每小时"就用小时。' },
    DIV_MUL_REVERSE: { label: '该除的做成乘法了', advice: '已知总价和单价，求数量 —— 要用总价 ÷ 单价，不是相乘。' },
    // ---- 第六单元 长方形、正方形的面积 ----
    AREA_PERIMETER: { label: '把周长算成了面积', advice: '周长是一圈的长度（长+宽然后再×2），面积是表面的大小（长×宽）。先想清楚问的是哪一个。' },
    AREA_UNIT_RATE: { label: '面积单位进率记错了', advice: '面积单位的进率是 100 不是 10：1 平方米 = 100 平方分米，1 平方分米 = 100 平方厘米。' },
    SIDE_SQUARE_CONFUSE: { label: '正方形面积算成了边长×2', advice: '边长 × 2 那是周长的一部分。正方形的面积是边长 × 边长。' },
    UNIT_CONVERT_DIR: { label: '换算方向反了', advice: '大单位换成小单位要乘进率（1 平方米 = 100 平方分米），小单位换大单位要除。' },
    // ---- 第七单元 条形统计图 ----
    AXIS_SCALE_WRONG: { label: '每格代表多少看错了', advice: '先看纵轴：一格代表几个。看错这一格，后面全错。' },
    READ_VALUE_WRONG: { label: '条形高度读错了', advice: '数格子的时候要对齐纵轴的刻度，别凭"看起来多高"去猜。' },
    COMPARE_WRONG: { label: '比多少看反了', advice: '问"最多/最少"就先找出最高和最低的那两根；问"相差多少"就大数减小数。' },
    SUM_WRONG: { label: '加起来算错了', advice: '求一共多少，要把每一项都算进去，一项一项加起来，别漏掉。' },
    // ---- 第四单元 探索规律：积的变化规律（教材 P52）----
    // 这一课的错几乎都不在计算上，而在"积到底跟着变几回"上，所以按变化的次数分标签。
    BASE_PROD: { label: '基准那道乘法算错了', advice: '先把原来那道算对 —— 它是整条规律的起点，起点错了后面全跟着错。' },
    PATTERN_BASE: { label: '把原来那道题的积抄过来了', advice: '乘数变了，积一定跟着变。先看清楚乘数各自乘了几、除以几。' },
    PATTERN_LINEAR: { label: '积只跟着变了一次', advice: '两个乘数都乘 k，积要被乘两回 k：先乘一次，再乘一次。' },
    PATTERN_OVER: { label: '积变的次数多了', advice: '数一数有几个乘数在变：只有一个乘数变，积就只变一回。' },
    PATTERN_DIV: { label: '该乘的除了、该除的乘了', advice: '乘数变大积才变大；乘数除以几（变小），积就跟着除以几。' },
    PATTERN_ADD: { label: '把「乘两次」算成了「加两次」', advice: '两个乘数都乘 3，积要乘 3×3=9，不是 3+3=6。乘和加不一样。' },
    // ---- 第五单元 归一 / 归总（教材 P64，教案：归一归总各给两种思路）----
    NO_UNIT_STEP: { label: '没先求出一份是多少', advice: '先把一份（一个、一本、一小时）算出来，再去算要的那几份。' },
    NO_TOTAL_STEP: { label: '没先求出一共是多少', advice: '这类题的总数不变。先用每份数 × 份数求出总数，再按新的每份数去分。' },
    UNIT_RATE_CALC: { label: '求一份那一步算错了', advice: '求一份是平均分，用除法。算完可以拿它乘回原来的份数检查一遍。' },
    CHANGE_WRONG: { label: '把"用去多少"当成了"找回多少"', advice: '题目问找回（还剩），还要拿总钱数减去用去的，别停在乘积那一步。' },
    COPY_GIVEN: { label: '把题里已有的那个数当成了答案', advice: '题里给的数对应的是原来的份数（或原来的每份数），条件一变就得重算。' },
    // ---- 第一单元 近似数反推最大 / 最小（同步试卷里的那类 ★ 拓展题）----
    MAXMIN_SIDE: { label: '往反方向找了', advice: '求最大：尾数尽量大但不能进位。求最小：要往前一个万借，靠进 1 才得到 35 万。' },
    BOUND_OVER: { label: '这一位填大了，会进位', advice: '要看的那一位一到 5 就进 1，近似数就不是题目给的那个万数了。' },
    BOUND_UNDER: { label: '这一位填小了，舍掉后少 1 万', advice: '这一位比 5 小就舍去，前一位不会进 1 —— 求最小的数时不能填得太小。' },
    COPY_APPROX: { label: '把近似数本身当成了答案', advice: '35 万写作 350000，它只是其中一个可能的数。题目要的是最大（或最小）的那一个。' },
    // ---- 拓展档（教材里标 ★ 的那几道）----
    // 这几条的共性是"题面里少了一步现成的条件"，所以错也错在"自己整理条件"这一步上，
    // 不是计算出错 —— 标签跟着这个来分，不要笼统归到"算错了"。
    HALF_WRONG: { label: '半价（打折那一步）没算对', advice: '先算出半价到底是多少钱，再乘人数。两类人各按各的价，别混在一起。' },
    CLASS_MIX: { label: '两类人的人数弄混了', advice: '老师和学生不是同一个价。先把两类人各有多少标出来，再各算一摊。' },
    CLASS_MISS: { label: '只算了一类人', advice: '题目里有两摊（两类人 / 两段路），算完一摊别忘了另一摊，最后要加起来。' },
    SAME_DIST_MISS: { label: '没抓住"路程不变"这个条件', advice: '去和回走的是同一段路。先用去时的速度×时间把这段路求出来，它就是回来要走的那段。' },
    MAXMIN_REVERSE: { label: '找成了乘积最小的那个', advice: '先看清楚题目问的是最大还是最小。要最大，就把大的数字往高位放。' },
    UNBALANCED: { label: '只顾着把三位数堆大', advice: '一个数特别大、另一个特别小，乘出来反而小。两个数要挨得近，乘积才最大。' },
    PLACE_LOW: { label: '大数字放到了低位上', advice: '数字越大越该往高的数位放（百位、十位）。放在个位上，这个数字就浪费了。' },
    // ---- 陷阱 / 转折题型（题干层埋点，干扰项仍然各对应一条真实错路）----
    EXTRA_INFO_USED: { label: '被多余条件带跑了', advice: '先把问题读清楚：问哪个量，就只算跟它有关的数。用不上的条件，别白算一遍。' },
    REMAINDER_IGNORED: { label: '把余数的意思读反了', advice: '除下来剩下的那些是"装不下的"，不是"多出来的空位"。想清楚余数代表什么再下结论。' },
    BOUND_JUDGE: { label: '差一点就算"正好"', advice: '够不够是精确的比较：差一张也不行，一张不多才算正好。比完再下结论。' },
    HAND_FROZEN: { label: '忘了时针自己也在走', advice: '分针走的时候时针也在慢慢走，半小时正好走半个大格。先看清时针的位置再算夹角。' },
    CLOCK_GRID: { label: '数大格时把半格丢了', advice: '钟面每一大格是 30°，时针走的半格也有 15°。把整格和半格分开数，别丢。' },
    // ---- 第四单元 卷子上的辨析题（判一判 / 选一选 / 找规律）----
    // 这一批对的是《单元检测试卷》第四单元的前三段。它们的共同点是：
    // 一道都不用"算出一个大数"，考的是说法对不对、位数够不够、两个式子等不等。
    TRAILING_ZERO_RULE: { label: '以为积末尾的 0 一定等于两个因数末尾 0 的个数之和', advice: '有效部分自己带 0 的时候（25 × 4 = 100），积末尾的 0 会比补上去的多。先算出有效部分的积，再看它末尾有没有 0。' },
    ZERO_RULE_TOO_STRICT: { label: '明明相等却判成了不相等', advice: '两个因数末尾 0 的个数加起来，正好等于积末尾 0 的个数 —— 这道题就是这种情况。' },
    PLACE_UNIT: { label: '用十位去乘，结果该表示"个十"', advice: '十位上的 2 去乘 306 得 612，这个 612 是 612 个十（也就是 6120），不是 612 个一。' },
    PLACE_UNIT_OVER: { label: '明明说对了却判成了错', advice: '用十位上的数去乘，得到的数表示的是"多少个十" —— 这句话是对的。' },
    DIGIT_COUNT_WRONG: { label: '积是几位数数错了', advice: '两位数 × 两位数：最小 10 × 10 = 100（三位），最大 99 × 99 = 9801（四位）。三位数 × 两位数：最小 100 × 10 = 1000（四位）。' },
    MIN_DIGIT_WRONG: { label: '□ 里能填的最小数推错了', advice: '从 1 开始一个一个试，哪个先够四位数就是哪个；也可以先算"至少要多大"，再定 □。' },
    EQUIV_WRONG: { label: '没看出哪个算式和原式的结果对不上', advice: '一个因数乘几、另一个因数除以几，积不变；两个因数都乘，积要乘两次。逐项算一算再选。' },
    HEAD_TAIL_WRONG: { label: '头同尾合十的规律用错了', advice: '头乘（头 + 1）写在前面，两个尾相乘写在后面；尾相乘不满 10 要补 0 占位（1 × 9 = 9，要写成 09）。' },
    // ---- 第一单元：计数单位的进率（平测填空的第一道常常就是它）----
    CARRY_LEVEL_OFF: { label: '两个单位隔了几级数错了', advice: '把单位按顺序排一遍：个、十、百、千、万、十万、百万、千万、亿。隔一级是 10，隔两级是 100，隔三级是 1000。' },
    CARRY_ZERO_COUNT: { label: '0 的个数对不上', advice: '相邻两个计数单位之间差一个 0。写完数一数 0 的个数，和两个单位的位置对一对。' },
    EQUAL_SIGN_WRONG: { label: '该写"等于"的地方写成了"约等于"', advice: '改写只是换个说法，数一点没变，要用"="。只有省掉了尾数、数的大小变了，才写"≈"。' },
    PERP_ONLY_ONE: { label: '以为垂线能画好几条', advice: '垂足的位置是唯一的：从这一点垂直下去，只会在直线上碰到一个点。点和垂足都定死了，那条垂线也就只有一条。' },
    // ---- 第二单元：对折 / 倍角 ----
    FOLD_ONCE_ONLY: { label: '只折了一次', advice: '对折一次是把角分成 2 份，再对折一次就分成 4 份。题目问"再对折一次"，要在上一次的基础上再除以 2。' },
    FOLD_NOT_HALF: { label: '以为对折之后度数不变', advice: '对折是让两条边完全重合，角被折痕分成两个一样大的角，所以每个角是原来的一半。' },
    // ---- 第三单元：两条直线相交成的四个角 ----
    OPPOSITE_AS_NEIGHBOR: { label: '把相对的那个角当成相邻的了', advice: '相对的两个角（对顶角）一样大，不用减；相邻的两个角合起来是 180°，才要用减法。' },
    NEIGHBOR_SAME: { label: '以为相邻的两个角也一样大', advice: '只有相对的两个角一样大。相邻的两个角一大一小，合起来正好是 180°。' },
    // ---- 第五单元：相遇问题 ----
    MEET_SINGLE_SPEED: { label: '只用了其中一个人的速度', advice: '相向而行是两个人一起把这段路走完的。先算出"一分钟两人合起来走多少米"（两个速度相加），再乘时间。' },
    MEET_ADD_TIME: { label: '把两个人的时间加起来了', advice: '两人是同时出发的，走的时间就是那一个时间，不用相加。要加的是速度，不是时间。' },
    MEET_SUM_WRONG: { label: '速度和算错了', advice: '两个速度相加是这一步的全部内容，加完可以估一估：两个人合起来一分钟该比任何一个人单独走得多。' },
    // ---- 第五单元：两种包装比单价 ----
    PACKAGE_DIRECTION: { label: '划算的那一种选反了', advice: '每袋（每包）的钱越少越划算。两个单价都算出来，再比大小，别看总价高低。' },
    PACKAGE_UNIT_RATE: { label: '每袋的单价算错了', advice: '总价 ÷ 袋数 = 每袋多少元。这一步是平均分，用除法。' },
    // ---- 第五单元：剩下的钱还能买几个 ----
    LEFT_TOTAL_AS_LEFT: { label: '拿总钱数直接去除，没先减掉花掉的', advice: '先算已经花了多少，用总钱数减掉才是"还剩的钱"，再用剩下的钱去除单价。' },
    // ---- 第六单元：面积的变化与铺砖 ----
    AREA_GROW_WRONG: { label: '把增加的面积算成了整块面积', advice: '问"增加了多少"，只算多出来那一条：增加的长 × 原来的宽。原来的那一块没有变。' },
    AREA_GROW_USE_LENGTH: { label: '拿增加的长去乘了原来的长', advice: '多出来的是一条窄条，它的宽是原来那个宽，不是长。长 × 宽里，宽一直没变。' },
    TILE_UNIT_MISS: { label: '平方米和平方分米没统一就除了', advice: '房间的面积用平方米，地砖的面积用平方分米 —— 先把房间面积换成平方分米（1 平方米 = 100 平方分米），再去除。' },
    TILE_SIZE_WRONG: { label: '地砖的面积算成了周长', advice: '方砖的面积是边长 × 边长。边长 × 4 那是它的周长，不是面积。' },
    SIDE_SCALE_LINEAR: { label: '边长扩大几倍，面积也当成了几倍', advice: '面积是边长 × 边长，两个边长都变大，所以要乘两次：边长扩大 3 倍，面积扩大 3 × 3 = 9 倍。' },
    UNIT_CHOICE_WRONG: { label: '面积单位选得不合适', advice: '教室、房间这类用平方米；桌面、书本用平方分米；指甲盖、邮票用平方厘米。先想这个东西有多大，再挑单位。' },
    // ---- 第七单元：一格代表几 ----
    CELL_TOO_SMALL: { label: '一格代表得太少，格子不够画', advice: '条形统计图一般只有十来格。一格代表太少，最大的那个数就会超出纸外 —— 先看最大的数，再定一格代表几。' },
    CELL_TOO_MANY: { label: '一格代表得太多，小数目看不出来', advice: '一格代表太多，小一点的数就只剩半格、甚至看不出来。让最小的数至少能占上一两格。' },
    // ---- 第一单元：万以上数的读法（课本 P4，教案《万以上数的读法》）----
    // 教案点名的三条易错，正好各占一个标签：
    //   "跨级连续 0 容易多读"、"每级末尾 0 不读"、"中间连续 0 只读一个零"。
    // 读法题没法让孩子"输入一串汉字"再判对错，所以做成选择题：
    // 给一个数，问"读作哪句对"，干扰项就是这三种经典读错法。
    READ_TAIL_ZERO: { label: '把每级末尾的 0 读出来了', advice: '每级末尾的 0 不读。先分级，看清楚哪些 0 在某一级的末尾，这些 0 一个都不读。' },
    READ_MID_ZERO_MANY: { label: '中间的连续 0 读多了', advice: '中间的 0，不管连续几个，都只读一个"零"。不是有几个 0 就读几个零。' },
    READ_MISS_ZERO: { label: '该读的零漏掉了', advice: '中间的 0（不在每级末尾）要读出来，一个或连续几个都读一个"零"，但不能一个都不读。' },
    READ_LEVEL_MISS: { label: '读完一级漏加"万"或"亿"', advice: '亿级读完加"亿"，万级读完加"万"。哪一级读完了，就要把这一级的单位名带上。' },
    // ---- 综合与实践：生活中的编码（课本 P25，教案《生活中的编码》）----
    // 教案点名的两条："分不清身份证各分段数字的功能"、"区分性别码反应慢"。
    // 只做"读码"这一块（能判分），"自主设计编码"没法判分不做。
    CODE_SEG_WRONG: { label: '把身份证某一段数字的含义记串了', advice: '前 6 位地址码，7~14 位出生日期，15~17 位顺序码（第 17 位单男双女），第 18 位校验码。' },
    CODE_SEX_REVERSE: { label: '性别码的单双数读反了', advice: '看第 17 位：单数是男，双数是女。先定位到第 17 位，再看它是单还是双。' },
    CODE_DATE_OFF: { label: '出生日期那一段看错了位', advice: '第 7~14 位是出生日期，从第 7 位起数 8 个数字，四位年份、两位月份、两位日期。' },
    OTHER: { label: '再算一遍试试', advice: '' }
  };

  /* ============================ 随机数工具 ============================ */
  function pickInt(rng, min, max) {
    return min + Math.floor(rng() * (max - min + 1));
  }

  // 取一个末位不为 0 的数（"有效部分"）
  function pickCore(rng, min, max) {
    for (var i = 0; i < 300; i++) {
      var v = pickInt(rng, min, max);
      if (v % 10 !== 0) return v;
    }
    return min;
  }

  // 取一个"凑整之后不会偏太多"的数。
  // 个位是 5 的数（25、35……）凑整要跳 5，两个这样的数碰到一起，
  // 估算值和精确值能差到 40% —— 那就不是估算，是乱估了，孩子也没法用它去检验精算。
  function pickEstimateNum(rng, min, max) {
    for (var i = 0; i < 300; i++) {
      var v = pickInt(rng, min, max);
      var u = v % 10;
      if (u !== 0 && u !== 5) return v;
    }
    return min;
  }

  // 因数末尾有几个 0
  function countZeros(n) {
    var s = String(n), m = s.match(/0+$/);
    return m ? m[0].length : 0;
  }

  function shuffle(rng, arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // 去重、去掉与正确答案相同的项
  function dedupeDistractors(answer, list) {
    var seen = {}, out = [];
    list.forEach(function (d) {
      if (d.value === answer) return;
      if (!isFinite(d.value) || d.value <= 0) return;
      if (Number(d.value) === Number(answer)) return;
      if (seen[d.value]) return;
      seen[d.value] = 1;
      out.push(d);
    });
    return out;
  }

  /* ============================ 通用步骤构造 ============================ */

  // 步骤①：有效部分相乘（送分，但它是方法的起点）
  function stepCore(ac, bc, core) {
    return {
      id: 'core',
      tier: 1,
      type: 'number',
      prompt: ac + ' × ' + bc + ' = ?',
      answer: core,
      distractors: [],
      hint: '先不看因数末尾的 0，把前面的有效数字相乘。',
      teach: [ac + ' × ' + bc + ' = ' + core]
    };
  }

  // 步骤②：要补几个 0
  //
  // 这里改过一次，值得记下来。原来的问法是"两个因数末尾一共有几个 0？"，答案是 3。
  // 但 500 × 60 = 30000 里明明有 4 个 0 —— 很自然会被读成"结果末尾有几个 0"，于是答 4。
  //
  // 关键不在于 3 和 4 谁对，而在于这个问法有两种读法。而歧义的代价不只是体验：
  // 答 4 会被判错，还会被归到"末尾 0 数多了"这个错因上 —— 一个理解得更细的孩子
  // 反而被记成想错了，错误归因的数据就被污染了。错因探针是这个方案的地基，不能脏。
  //
  // 所以问法必须**点名是哪两个数**，不能只写"两个因数"（那才有"结果"的读法）。
  function stepZeroCount(totalZeros, a, b, aZeros, bZeros, rng) {
    var cands = [totalZeros];
    if (totalZeros - 1 >= 0) cands.push(totalZeros - 1);
    cands.push(totalZeros + 1);
    cands = cands.filter(function (v, i, arr) { return arr.indexOf(v) === i; });

    var options = shuffle(rng, cands).map(function (v) {
      return {
        value: v,
        label: v + ' 个',
        tag: v === totalZeros ? null : (v < totalZeros ? 'ZERO_COUNT_LOW' : 'ZERO_COUNT_HIGH')
      };
    });

    return {
      id: 'zeros',
      tier: 2,
      type: 'choice',
      // 点名两个数，去掉"结果"那一种读法
      prompt: a + ' 和 ' + b + '，末尾一共有几个 0？',
      answer: totalZeros,
      options: options,
      hint: '分别看 ' + a + ' 和 ' + b + ' 的末尾各有几个 0，加起来就是要补的个数。',
      teach: [
        a + ' 末尾有 ' + aZeros + ' 个 0，' + b + ' 末尾有 ' + bZeros + ' 个 0',
        '一共 ' + totalZeros + ' 个，所以要在有效部分的积后面补 ' + totalZeros + ' 个 0'
      ]
    };
  }

  // 步骤③：最终答案（核心步骤）
  //
  // 参数用对象传，不用一长串位置参数。7 个位置参数太容易传错顺序，
  // 而"传错了题目看着还挺像回事"正是这类题最危险的一种 bug。
  function stepFinal(info) {
    var a = info.a, b = info.b, core = info.core;
    var answer = info.answer, totalZeros = info.totalZeros;

    var distractors = dedupeDistractors(answer, [
      { value: answer / 10, tag: 'ZERO_LOW' },
      { value: answer * 10, tag: 'ZERO_HIGH' },
      { value: core, tag: 'FORGOT_ZEROS' },
      { value: answer + pickIntFix(answer), tag: 'CORE_CALC' }
    ]);

    var teach = [
      '① 先不看末尾的 0：' + info.aCore + ' × ' + info.bCore + ' = ' + core,
      '② ' + a + ' 和 ' + b + ' 末尾一共 ' + totalZeros + ' 个 0',
      '③ 把 0 补回去：' + answer
    ];

    // 有效部分的积本身就带 0 的时候（5 × 6 = 30），结果末尾的 0 会比"补的个数"多一个。
    // 不说明白，孩子和家长都会以为系统数错了 —— 而这恰恰是这类题最值得讲的一个点。
    var coreZeros = countZeros(core);
    if (coreZeros > 0) {
      teach.push('④ 注意：' + core + ' 末尾本身已经有 ' + coreZeros + ' 个 0，' +
        '所以 ' + answer + ' 末尾一共是 ' + countZeros(answer) + ' 个 0 —— 这不是多补了。');
    }

    return {
      id: 'final',
      tier: 0,
      type: 'number',
      prompt: a + ' × ' + b + ' = ?',
      answer: answer,
      distractors: distractors,
      hint: '有效部分是 ' + core + '，再数一数要补几个 0。',
      teach: teach
    };
  }

  // 给 CORE_CALC 造一个"看着像"的错数（不破坏答案）
  function pickIntFix(answer) {
    var d = Math.max(2, Math.round(Math.abs(answer) * 0.03));
    return d;
  }

  /* ============================ 模板族 ============================ */

  // 族 A：两个因数末尾都有 0（250 × 40 / 300 × 40 / 20 × 30）
  function familyBothZeros(spec) {
    return {
      id: spec.id,
      kp: spec.kp,
      difficulty: spec.difficulty,
      shape: spec.shape,
      // 方法挂在"题目形态"上，不是挂在知识点上 ——
      // 同一个知识点里不同题型的解法本来就不同（见下面 T-0404-D）。
      method: spec.method,
      gen: function (rng) {
        var aCore = spec.aCore(rng);
        var bCore = spec.bCore(rng);
        var aZeros = spec.aZeros;
        var bZeros = spec.bZeros;
        var a = aCore * Math.pow(10, aZeros);
        var b = bCore * Math.pow(10, bZeros);
        var core = aCore * bCore;
        var totalZeros = aZeros + bZeros;
        var answer = a * b;

        return {
          // 题干必须带数字、放在最前面 —— 否则孩子一上来就看到"① 25 × 4 = ?"，
          // 摸不着头脑：这是哪道题的一步？阶梯是拆解，不是替代原题。
          stem: a + ' × ' + b + ' = ?',
          steps: [
            stepCore(aCore, bCore, core),
            stepZeroCount(totalZeros, a, b, aZeros, bZeros, rng),
            stepFinal({
              a: a, b: b, aCore: aCore, bCore: bCore,
              core: core, totalZeros: totalZeros, answer: answer
            })
          ],
          facts: { a: a, b: b, aCore: aCore, bCore: bCore, core: core, totalZeros: totalZeros, answer: answer }
        };
      }
    };
  }

  // 族 B：只有乘数末尾有 0（348 × 20）
  // 这是"积的数位"最容易错的一类，单独做成一个族
  function familyMultiplierZeros(spec) {
    return {
      id: spec.id,
      kp: spec.kp,
      difficulty: spec.difficulty,
      shape: spec.shape,
      // 方法挂在"题目形态"上，不是挂在知识点上 ——
      // 同一个知识点里不同题型的解法本来就不同（见下面 T-0404-D）。
      method: spec.method,
      gen: function (rng) {
        var aCore = spec.aCore(rng);      // 三位数，末位非 0
        var bCore = pickCore(rng, 2, 9);  // 一位数
        var bZeros = 1;
        var a = aCore;
        var b = bCore * 10;
        var step1 = a * bCore;
        var answer = a * b;

        return {
          stem: a + ' × ' + b + ' = ?',
          steps: [
            {
              id: 'core',
              tier: 1,
              type: 'number',
              prompt: a + ' × ' + bCore + ' = ?',
              answer: step1,
              distractors: [],
              hint: '先不看乘数末尾的 0，用它前面的数字去乘。',
              teach: [a + ' × ' + bCore + ' = ' + step1]
            },
            {
              id: 'final',
              tier: 0,
              type: 'number',
              prompt: a + ' × ' + b + ' = ?',
              answer: answer,
              distractors: dedupeDistractors(answer, [
                { value: step1, tag: 'DIGIT_SHIFT' },
                { value: answer * 10, tag: 'ZERO_HIGH' },
                { value: answer / 10, tag: 'ZERO_LOW' }
              ]),
              hint: '乘数是 ' + b + '，比 ' + bCore + ' 后面多了一个 0，积也要多一个 0。',
              teach: [
                '① ' + a + ' × ' + bCore + ' = ' + step1,
                '② 乘数 ' + b + ' 末尾有 1 个 0，积后面也要补 1 个 0',
                '③ 所以 ' + a + ' × ' + b + ' = ' + answer
              ]
            }
          ],
          facts: { a: a, b: b, aCore: aCore, bCore: bCore, core: step1, totalZeros: 1, answer: answer }
        };
      }
    };
  }

  // 族 C：只有被乘数末尾有 0（250 × 24）—— 拆成两部分相加
  function familyMultiplicandZeros(spec) {
    return {
      id: spec.id,
      kp: spec.kp,
      difficulty: spec.difficulty,
      shape: spec.shape,
      // 方法挂在"题目形态"上，不是挂在知识点上 ——
      // 同一个知识点里不同题型的解法本来就不同（见下面 T-0404-D）。
      method: spec.method,
      gen: function (rng) {
        var aCore = spec.aCore(rng);          // 两位数，末位非 0
        var a = aCore * 10;                    // 末尾 1 个 0
        var bt = pickInt(rng, 1, 4);           // 十位
        var bu = pickCore(rng, 2, 9);          // 个位，末位非 0
        var b = bt * 10 + bu;

        var p1 = a * (bt * 10);
        var p2 = a * bu;
        var answer = a * b;

        return {
          stem: a + ' × ' + b + ' = ?',
          steps: [
            {
              id: 'part1',
              tier: 1,
              type: 'number',
              prompt: a + ' × ' + (bt * 10) + ' = ?',
              answer: p1,
              distractors: [],
              hint: '先算 ' + a + ' 乘整十的那部分。',
              teach: [a + ' × ' + (bt * 10) + ' = ' + p1]
            },
            {
              id: 'part2',
              tier: 1,
              type: 'number',
              prompt: a + ' × ' + bu + ' = ?',
              answer: p2,
              distractors: [],
              hint: '再算个位的那部分。',
              teach: [a + ' × ' + bu + ' = ' + p2]
            },
            {
              id: 'final',
              tier: 0,
              type: 'number',
              prompt: a + ' × ' + b + ' = ?',
              answer: answer,
              distractors: dedupeDistractors(answer, [
                { value: p1, tag: 'SPLIT_SUM' },
                { value: p1 + p2 * 10, tag: 'SPLIT_SUM' },
                { value: Math.abs(p1 - p2), tag: 'SPLIT_SUM' }
              ]),
              hint: '把 ' + b + ' 拆成 ' + (bt * 10) + ' + ' + bu + '，两部分加起来。',
              teach: [
                '① 把 ' + b + ' 拆成 ' + (bt * 10) + ' + ' + bu,
                '② ' + a + ' × ' + (bt * 10) + ' = ' + p1,
                '③ ' + a + ' × ' + bu + ' = ' + p2,
                '④ ' + p1 + ' + ' + p2 + ' = ' + answer
              ]
            }
          ],
          facts: { a: a, b: b, core: p1, totalZeros: 1, answer: answer }
        };
      }
    };
  }

  // 族 D：估算（48 × 32 ≈ ? ／ 198 × 32 ≈ ?）
  // 注意：估算答案与精确值必然有偏差，所以因数的取值范围是刻意收窄的 ——
  // 保证"估算结果"离精确值不超过约 25%，否则孩子估出来会以为自己算错了。
  var ROUND_UNITS = [1, 2, 3, 4, 6, 7, 8, 9];   // 避开 0 和 5，不制造"刚好一半"的边界

  function familyEstimate(spec) {
    return {
      id: spec.id,
      kp: spec.kp,
      difficulty: spec.difficulty,
      shape: spec.shape,
      // 方法挂在"题目形态"上，不是挂在知识点上 ——
      // 同一个知识点里不同题型的解法本来就不同（见下面 T-0404-D）。
      method: spec.method,
      gen: function (rng) {
        var a, aR, aUnit;
        if (spec.aDigits === 3) {
          var aH = pickInt(rng, 2, 8);
          // 后两位收窄到 30~70（凑整误差才可控），并且避开 50 ——
          // 后两位正好是 50 时，两个整百数一样近，答案是平局，这题就废了。
          var aRest = pickInt(rng, 30, 49);
          if (rng() < 0.5) aRest = pickInt(rng, 51, 70);
          a = aH * 100 + aRest;
          aR = aRest > 50 ? (aH + 1) * 100 : aH * 100;
          aUnit = 100;
        } else {
          var aT = pickInt(rng, 3, 8);
          var aU = ROUND_UNITS[pickInt(rng, 0, ROUND_UNITS.length - 1)];
          a = aT * 10 + aU;
          aR = aU >= 5 ? (aT + 1) * 10 : aT * 10;
          aUnit = 10;
        }

        var bT = pickInt(rng, 3, 8);
        var bU = ROUND_UNITS[pickInt(rng, 0, ROUND_UNITS.length - 1)];
        var b = bT * 10 + bU;
        var bR = bU >= 5 ? (bT + 1) * 10 : bT * 10;
        var bUnit = 10;

        var estimate = aR * bR;
        var exact = a * b;

        function roundStep(name, val, rounded, unit) {
          var unitName = unit === 100 ? '百' : '十';
          var cands = [rounded, rounded - unit, rounded + unit].filter(function (v) { return v > 0; });
          cands = cands.filter(function (v, i, arr) { return arr.indexOf(v) === i; });
          return {
            id: name,
            tier: 1,
            type: 'choice',
            prompt: '把 ' + val + ' 看成最接近的整' + unitName + '数，是多少？',
            answer: rounded,
            options: shuffle(rng, cands).map(function (v) {
              return { value: v, label: String(v), tag: v === rounded ? null : 'ROUND_WRONG' };
            }),
            hint: '把它和左右两边的整' + unitName + '数比一比，谁离得更近。',
            teach: [val + ' 最接近的整' + unitName + '数是 ' + rounded]
          };
        }

        return {
          stem: '估算 ' + a + ' × ' + b + ' 大约是多少。',
          steps: [
            roundStep('roundA', a, aR, aUnit),
            (function () {
              var s = roundStep('roundB', b, bR, bUnit);
              s.tier = 2;   // 第二个凑整除步骤只在最强支架下出现
              return s;
            })(),
            {
              id: 'final',
              tier: 0,
              type: 'number',
              prompt: a + ' × ' + b + ' ≈ ?（填估算结果）',
              answer: estimate,
              distractors: dedupeDistractors(estimate, [
                { value: exact, tag: 'EXACT_NOT_ESTIMATE' },   // 算了准确值，没有估算
                { value: aR * b, tag: 'HALF_ROUNDED' },        // 只凑整了第一个因数
                { value: a * bR, tag: 'HALF_ROUNDED' },        // 只凑整了第二个因数
                { value: estimate * 10, tag: 'ZERO_HIGH' }
              ]),
              hint: '把两个因数都看成整十、整百数之后，就变成口算了：' + aR + ' × ' + bR,
              teach: [
                '① ' + a + ' ≈ ' + aR + '，' + b + ' ≈ ' + bR,
                '② ' + aR + ' × ' + bR + ' = ' + estimate,
                '③ 所以 ' + a + ' × ' + b + ' 大约等于 ' + estimate
              ]
            }
          ],
          facts: { a: a, b: b, core: estimate, totalZeros: 0, answer: estimate, isEstimate: true }
        };
      }
    };
  }

  // 族 D-2：估算的最浅一层 —— 两位数 × 一位数，只凑整一个数（39 × 4 ≈ ?）
  //
  // 为什么它比 T-0406-A 低一档，而不是"同一件事出个简单的数"：
  // 巩固档难在**同时管两个因数**的凑整，孩子是在"哪个数看成多少"上就串了，
  // 不是在乘法上。先只动一个数，把"看成最接近的整十数"这一步单独站住。
  //
  // 也正因为如此，这一档**不能**用 HALF_ROUNDED 当错因 ——
  // 在这儿"只凑整一个数"就是正确做法（一位数没什么可凑的），
  // 拿它当错误会冤枉人，还会往归因数据里灌进一条假的。
  function familyEstimateOneDigit(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var aT = pickInt(rng, 2, 8);
        var aU = ROUND_UNITS[pickInt(rng, 0, ROUND_UNITS.length - 1)];
        var a = aT * 10 + aU;
        var aR = aU >= 5 ? (aT + 1) * 10 : aT * 10;
        var aOther = aU >= 5 ? aT * 10 : (aT + 1) * 10;   // 另一个整十数（看反方向就落到它上面）
        var b = pickInt(rng, 2, 4);
        var estimate = aR * b;
        var exact = a * b;

        var cands = [aR, aR - 10, aR + 10].filter(function (v) { return v > 0; });

        return {
          stem: '估算 ' + a + ' × ' + b + ' 大约是多少。',
          steps: [
            {
              id: 'round',
              tier: 1,
              type: 'choice',
              prompt: '把 ' + a + ' 看成最接近的整十数，是多少？',
              answer: aR,
              options: shuffle(rng, cands).map(function (v) {
                return { value: v, label: String(v), tag: v === aR ? null : 'ROUND_WRONG' };
              }),
              hint: '看个位：' + aU + '，' + (aU >= 5 ? '比 5 大，往上看一个十。' : '比 5 小，往下看，十位不变。'),
              teach: [a + ' 最接近的整十数是 ' + aR]
            },
            {
              id: 'final',
              tier: 0,
              type: 'number',
              prompt: a + ' × ' + b + ' ≈ ?（填估算结果）',
              answer: estimate,
              distractors: dedupeDistractors(estimate, [
                { value: exact, tag: 'EXACT_NOT_ESTIMATE' },
                { value: aOther * b, tag: 'ROUND_WRONG' }
              ]),
              hint: '把 ' + a + ' 换成 ' + aR + ' 再乘：' + aR + ' × ' + b + '，这一步是口算。',
              teach: [
                '① ' + a + ' ≈ ' + aR + '（' + b + ' 本来就是一位数，不用再看）',
                '② ' + aR + ' × ' + b + ' = ' + estimate,
                '③ 所以 ' + a + ' × ' + b + ' 大约等于 ' + estimate
              ]
            }
          ],
          facts: {
            kind: 'estimate-one-digit', isEstimate: true,
            a: a, b: b, aR: aR, answer: estimate
          }
        };
      }
    };
  }

  // 族 E：改写（380000 = 38 万 ／ 1200000000 = 12 亿）
  //
  // 干扰项只留两条真正会犯的错：
  //   · 少去掉一个 0（38 → 380）
  //   · 根本没改写，把原数照抄进来（380000）
  // 想不出第三条有把握的就不凑 —— 宁可选项少，也不要污染归因数据。
  //
  // k 取末位非 0 的数：这样原数末尾的 0 正好是要去掉的个数，
  // 不会多出一个 0 来让孩子以为是"去掉 5 个"。
  function familyRewrite(spec) {
    return {
      id: spec.id,
      kp: spec.kp,
      difficulty: spec.difficulty,
      shape: spec.shape,
      method: spec.method,
      gen: function (rng) {
        var k = pickCore(rng, spec.kMin, spec.kMax);
        var dropZeros = spec.dropZeros;
        var unitName = spec.unitName;
        var raw = k * Math.pow(10, dropZeros);
        var unitValue = '1' + new Array(dropZeros + 1).join('0');

        var cands = [dropZeros];
        if (dropZeros - 1 > 0) cands.push(dropZeros - 1);
        cands.push(dropZeros + 1);

        var dropStep = {
          id: 'drop',
          tier: 1,
          type: 'choice',
          prompt: '把 ' + raw + ' 改写成用「' + unitName + '」作单位的数，' +
            '要去掉 ' + raw + ' 末尾的几个 0？',
          answer: dropZeros,
          options: shuffle(rng, cands).map(function (v) {
            return {
              value: v,
              label: v + ' 个',
              tag: v === dropZeros ? null : (v < dropZeros ? 'UNIT_ZERO_FEW' : 'UNIT_ZERO_MORE')
            };
          }),
          hint: '1 ' + unitName + ' = ' + unitValue + '。数一数 ' + unitValue +
            ' 的末尾有几个 0，就是要去掉的个数。',
          teach: ['1 ' + unitName + ' = ' + unitValue + '，去掉 ' + dropZeros +
            ' 个 0 就换成「' + unitName + '」作单位']
        };

        var finalStep = {
          id: 'final',
          tier: 0,
          type: 'number',
          prompt: raw + ' = （　）' + unitName,
          answer: k,
          distractors: dedupeDistractors(k, [
            { value: k * 10, tag: 'UNIT_ZERO_FEW' },
            { value: raw, tag: 'NOT_REWRITTEN' }
          ]),
          hint: '先去掉 ' + raw + ' 末尾的 ' + dropZeros + ' 个 0。',
          teach: [
            '① 改写成「' + unitName + '」作单位，要去掉末尾 ' + dropZeros + ' 个 0',
            '② ' + raw + ' 去掉末尾 ' + dropZeros + ' 个 0 是 ' + k,
            '③ 所以 ' + raw + ' = ' + k + unitName
          ]
        };

        return {
          stem: '把 ' + raw + ' 改写成用「' + unitName + '」作单位的数。',
          steps: [dropStep, finalStep],
          facts: {
            kind: 'rewrite', raw: raw, k: k, dropZeros: dropZeros,
            unitName: unitName, expect: k
          }
        };
      }
    };
  }

  // 族 F：求近似数（384400 ≈ 38 万 ／ 1496000000 ≈ 15 亿）
  //
  // 这一类最容易错的不是"四舍五入"这四个字，而是**看错了哪一位**：
  // 省略万位后面的尾数要看千位，可孩子很自然地就去看百位。
  // 所以"看错数位"单独占一个错因标签，不混进"该进没进"里 ——
  // 混在一起就没法区分"规则不会"和"看错地方"，干预方式完全不同。
  function familyRound(spec) {
    return {
      id: spec.id,
      kp: spec.kp,
      difficulty: spec.difficulty,
      shape: spec.shape,
      method: spec.method,
      gen: function (rng) {
        var unitName = spec.unitName;         // '万' / '亿'
        var unitPow = spec.unitPow;           // 10000 / 100000000
        var lookPow = unitPow / 10;           // 要看的那一位：千位 / 千万位
        var lookName = spec.lookName;
        var nextPow = lookPow / 10;           // 更后面一位：百位 / 百万位
        var nextName = spec.nextName;

        var w = pickInt(rng, spec.wMin, spec.wMax);
        var d = spec.digit ? spec.digit(rng) : pickInt(rng, 0, 9);   // 关键位上的数字
        // 尾数不能为 0，否则"省略尾数"没东西可省，这题就是废题
        var rest = pickInt(rng, 1, lookPow - 1);
        var n = w * unitPow + d * lookPow + rest;

        var up = d >= 5;
        var answer = up ? w + 1 : w;
        var wrongDir = up ? w : w + 1;               // 该进没进 / 该舍没舍
        //
        // 注意：「看错数位」这个错因**不能**放进最终答案的干扰项里。
        // 无论看千位还是看百位，算出来的结果都只能是 w 或 w+1 ——
        // 也就是"正确答案"或"该进没进"，数值上和它们完全重合，
        // 放进去必然被去重掉，孩子答错了也归不出这个因。
        // 所以这条错误路径只在 tier 1 的"要看哪一位"那一步上探测。

        var lookStep = {
          id: 'look',
          tier: 1,
          type: 'choice',
          prompt: '省略「' + unitName + '」位后面的尾数，要看哪一位上的数？',
          answer: lookPow,
          options: shuffle(rng, [lookPow, nextPow, unitPow]).map(function (v) {
            var name = v === lookPow ? lookName : (v === nextPow ? nextName : unitName + '位');
            return { value: v, label: name, tag: v === lookPow ? null : 'WRONG_DIGIT' };
          }),
          hint: '要省掉哪一位后面的数，就看紧挨着它右边的那一位。',
          teach: ['省略' + unitName + '位后面的尾数，要看' + lookName]
        };

        var dirStep = {
          id: 'dir',
          tier: 2,
          type: 'choice',
          prompt: lookName + '上是 ' + d + '，尾数该舍去还是进 1？',
          answer: up ? 2 : 1,
          options: shuffle(rng, [1, 2]).map(function (v) {
            return {
              value: v,
              label: v === 1 ? '舍去' : '进 1',
              tag: v === (up ? 2 : 1) ? null : 'ROUND_DIR'
            };
          }),
          hint: '0~4 舍去，5~9 进 1。',
          teach: [lookName + '上是 ' + d + '，' + (up ? '5 及以上，进 1' : '比 5 小，舍去')]
        };

        var finalStep = {
          id: 'final',
          tier: 0,
          type: 'number',
          prompt: n + ' ≈ （　）' + unitName,
          answer: answer,
          distractors: dedupeDistractors(answer, [
            { value: wrongDir, tag: 'ROUND_DIR' },
            { value: w * unitPow, tag: 'NOT_IN_UNIT' }
          ]),
          hint: '看清' + lookName + '上是几，决定舍还是进，再去掉' + unitName + '位后面的尾数。',
          teach: [
            '① 省略' + unitName + '位后面的尾数，要看' + lookName,
            '② ' + lookName + '上是 ' + d + '，' + (up ? '进 1' : '舍去'),
            '③ 所以 ' + n + ' ≈ ' + answer + unitName
          ]
        };

        return {
          stem: '把 ' + n + ' 省略' + unitName + '位后面的尾数，求近似数。',
          steps: [lookStep, dirStep, finalStep],
          facts: {
            kind: 'approx', n: n, w: w, lookDigit: d, answer: answer,
            unitName: unitName, expect: answer
          }
        };
      }
    };
  }

  /* ==================== 第二单元 角的度量（课本 P30—38）==================== */
  var ANGLE_TYPES = [
    { value: 1, name: '锐角' },
    { value: 2, name: '直角' },
    { value: 3, name: '钝角' },
    { value: 4, name: '平角' },
    { value: 5, name: '周角' }
  ];

  function typeOfDeg(deg) {
    if (deg < 90) return 1;
    if (deg === 90) return 2;
    if (deg < 180) return 3;
    if (deg === 180) return 4;
    return 5;
  }

  function angleTypeName(v) {
    var t = ANGLE_TYPES.filter(function (x) { return x.value === v; })[0];
    return t ? t.name : '';
  }

  // 选错类型的错因要看"正确答案 + 选了什么"这一对 —— 单看一个选项说不出他错在哪。
  // 这跟乘法那边的标签不一样：那边一个错数对应一种错法，这边得比对两个。
  function angleTypeErrorTag(chosen, correct) {
    if (chosen === 2) return 'RIGHT_CONFUSE';                      // 一律拿直角去套
    if (correct === 4 && chosen === 3) return 'FLAT_AS_OBTUSE';     // 180° 当成钝角（教材易错点 3）
    if (correct === 3 && chosen === 4) return 'OBTUSE_AS_FLAT';
    if (correct === 5) return 'ROUND_FLAT_MIX';                     // 周角认错
    if (chosen === 5) return 'ROUND_MISUSE';                        // 乱用周角
    return 'TYPE_REVERSE';
  }

  // 辅助步骤：先和直角比一比。判断类型最容易错的就是"没比就下结论"。
  function stepCompareRight(deg, rng) {
    var right = deg < 90 ? 1 : (deg === 90 ? 2 : 3);
    var opts = [
      { value: 1, label: '比直角小' },
      { value: 2, label: '正好是直角' },
      { value: 3, label: '比直角大' }
    ].map(function (o) {
      return { value: o.value, label: o.label, tag: o.value === right ? null : 'CMP_RIGHT_WRONG' };
    });
    return {
      id: 'cmp',
      tier: 1,
      type: 'choice',
      prompt: deg + '° 这个角和直角（90°）比一比，谁大？',
      answer: right,
      options: shuffle(rng, opts),
      hint: '直角是 90°，方方正正的。先比大小，再定名字。',
      teach: [deg + '° ' + (right === 1 ? '比 90° 小' : (right === 2 ? '正好是 90°' : '比 90° 大'))]
    };
  }

  // 族 G：角的分类（给度数 / 看图）
  function familyAngleClassify(spec) {
    return {
      id: spec.id,
      kp: spec.kp,
      difficulty: spec.difficulty,
      shape: spec.shape,
      method: spec.method,
      gen: function (rng) {
        var deg = spec.pickDeg(rng);
        var correct = typeOfDeg(deg);
        var options = ANGLE_TYPES.map(function (t) {
          return {
            value: t.value,
            label: t.name,
            tag: t.value === correct ? null : angleTypeErrorTag(t.value, correct)
          };
        });

        return {
          stem: spec.figure
            ? '看下面的角，判断它是哪一类角。'
            : '判断 ' + deg + '° 这个角是哪一类角。',
          figure: spec.figure ? { type: 'angle', deg: deg } : null,
          steps: [
            stepCompareRight(deg, rng),
            {
              id: 'type',
              tier: 0,
              type: 'choice',
              prompt: spec.figure ? '这个角是（　）' : deg + '° 的角是（　）',
              answer: correct,
              options: shuffle(rng, options),
              hint: '先和直角（90°）比，再看它到没到 180°，最后对上名字。',
              teach: [
                '锐角 < 90°，直角 = 90°，钝角 90°~180°，平角 = 180°，周角 = 360°',
                deg + '° 是' + angleTypeName(correct)
              ]
            }
          ],
          facts: { kind: 'angle-class', deg: deg, expect: correct }
        };
      }
    };
  }

  // 族 H：角的大小与边的长短无关（教材 P33，易错点 2）
  function familyAngleEdge(spec) {
    return {
      id: spec.id,
      kp: spec.kp,
      difficulty: spec.difficulty,
      shape: spec.shape,
      method: spec.method,
      gen: function (rng) {
        var deg = pickInt(rng, 30, 130);
        return {
          stem: '∠1 的两条边画得很长，∠2 的两条边画得很短，但它们张开的大小一样，都是 ' + deg + '°。',
          steps: [
            {
              id: 'idea',
              tier: 1,
              type: 'choice',
              prompt: '角的大小和两条边画得长不长，有关系吗？',
              answer: 2,
              options: shuffle(rng, [
                { value: 1, label: '有，边画得越长角越大', tag: 'EDGE_LENGTH_CONFUSE' },
                { value: 2, label: '没有，只看张开的大小', tag: null }
              ]),
              hint: '想想活动角：把边往外延长，张开的大小变了吗？',
              teach: ['角的大小只和两条边张开的大小有关，与边的长短无关']
            },
            {
              id: 'cmp',
              tier: 0,
              type: 'choice',
              prompt: '那么 ∠1 和 ∠2 比，哪个角大？',
              answer: 3,
              options: shuffle(rng, [
                { value: 1, label: '∠1 大（它的边更长）', tag: 'EDGE_LENGTH_CONFUSE' },
                { value: 2, label: '∠2 大', tag: 'EDGE_LENGTH_CONFUSE' },
                { value: 3, label: '一样大', tag: null }
              ]),
              hint: '两个角张开的大小都是 ' + deg + '°。',
              teach: ['∠1 和 ∠2 都是 ' + deg + '°，张开得一样大，所以两个角一样大']
            }
          ],
          facts: { kind: 'angle-edge', deg: deg, expect: 3 }
        };
      }
    };
  }

  // 族 I：角的计算 —— 整角分成两块，已知一块求另一块
  // 整角名称必须查表。
  // 原来是"不是平角就是周角"的二选一，于是 whole=90（直角）时题干被拼成
  // "周角是多少度？"、答案却是 90 —— 孩子答 360 反被判错，还被告知"正确答案 90"。
  // 直角也是整角，二选一在这里是错的。
  var WHOLE_ANGLE_NAME = { 360: '周角', 180: '平角', 90: '直角' };

  function familyAngleSplit(spec) {
    return {
      id: spec.id,
      kp: spec.kp,
      difficulty: spec.difficulty,
      shape: spec.shape,
      method: spec.method,
      gen: function (rng) {
        var whole = spec.whole;                        // 90 / 180 / 360
        var wholeName = WHOLE_ANGLE_NAME[whole] || (whole + '°的角');
        var x = pickInt(rng, spec.xMin, spec.xMax);    // 已知的那一块
        var rest = whole - x;
        // 最常和它认错的那个整角
        var other = whole === 90 ? 180 : (whole === 360 ? 180 : 360);

        return {
          stem: '一个' + wholeName + '被分成两个角，其中一个是 ' + x + '°。',
          steps: [
            {
              id: 'whole',
              tier: 1,
              type: 'choice',
              prompt: wholeName + '是多少度？',
              answer: whole,
              options: shuffle(rng, [90, 180, 360].map(function (v) {
                return { value: v, label: v + '°', tag: v === whole ? null : 'WHOLE_ANGLE_WRONG' };
              })),
              // 提示里刻意不出现度数：三个选项就是 90 / 180 / 360，
              // 一提数字就等于把答案念出来了，这一步的探测也就白放了。
              hint: '想想这三个名字是怎么来的：直角方方正正，平角张开成一条直线，周角转了一整圈。',
              teach: [wholeName + '是 ' + whole + '°']
            },
            {
              id: 'rest',
              tier: 0,
              type: 'number',
              prompt: '另一个角是多少度？',
              answer: rest,
              distractors: dedupeDistractors(rest, [
                { value: other - x, tag: 'WHOLE_ANGLE_WRONG' },      // 整角认错了
                { value: whole + x, tag: 'ADD_NOT_SUB' },            // 该减做成加
                { value: rest + pickIntFix(rest), tag: 'SUB_CALC' },
                { value: Math.abs(rest - pickIntFix(rest)), tag: 'SUB_CALC' }
              ]),
              hint: '用整角 ' + whole + '° 减去已知的 ' + x + '°。',
              teach: [
                '① 整角是 ' + whole + '°',
                '② ' + whole + ' − ' + x + ' = ' + rest,
                '③ 另一个角是 ' + rest + '°'
              ]
            }
          ],
          facts: { kind: 'angle-split', whole: whole, x: x, rest: rest, expect: rest }
        };
      }
    };
  }

  // 族 J：角的大小关系换算（1 周角 = 2 平角 = 4 直角，教材 P32）
  var ANGLE_UNITS = [
    { name: '周角', deg: 360 },
    { name: '平角', deg: 180 },
    { name: '直角', deg: 90 }
  ];

  function familyAngleRelation(spec) {
    return {
      id: spec.id,
      kp: spec.kp,
      difficulty: spec.difficulty,
      shape: spec.shape,
      method: spec.method,
      gen: function (rng) {
        var i, j;
        if (spec.big !== undefined) {
          // 基础档：指定只考某一对（见 T-0204-F），不让周角进来搅
          i = spec.big; j = spec.small;
        } else {
          i = pickInt(rng, 0, 1);          // 大的那个：0 周角 / 1 平角
          j = pickInt(rng, i + 1, 2);      // 小的那个
        }
        var big = ANGLE_UNITS[i], small = ANGLE_UNITS[j];
        var answer = big.deg / small.deg;

        return {
          stem: '角的大小关系：1 周角 = 2 平角 = 4 直角。',
          steps: [
            {
              id: 'deg',
              tier: 1,
              type: 'choice',
              prompt: '1 个' + big.name + '是多少度？',
              answer: big.deg,
              options: shuffle(rng, [360, 180, 90].map(function (v) {
                return { value: v, label: v + '°', tag: v === big.deg ? null : 'WHOLE_ANGLE_WRONG' };
              })),
              hint: '直角 90°，平角是它的 2 倍，周角又是平角的 2 倍。',
              teach: ['1 个' + big.name + ' = ' + big.deg + '°']
            },
            {
              id: 'how',
              tier: 0,
              type: 'number',
              prompt: '1 个' + big.name + ' = （　）个' + small.name,
              answer: answer,
              distractors: dedupeDistractors(answer, [
                { value: answer - 1, tag: 'RELATION_WRONG' },
                { value: answer + 1, tag: 'RELATION_WRONG' },
                { value: answer * 2, tag: 'RELATION_WRONG' }
              ]),
              hint: big.deg + ' ÷ ' + small.deg + ' = ?',
              teach: [
                '① ' + big.name + ' = ' + big.deg + '°，' + small.name + ' = ' + small.deg + '°',
                '② ' + big.deg + ' ÷ ' + small.deg + ' = ' + answer,
                '③ 1 个' + big.name + ' = ' + answer + ' 个' + small.name
              ]
            }
          ],
          facts: { kind: 'angle-relation', big: big.name, small: small.name, expect: answer }
        };
      }
    };
  }

  // 族 K：三角尺拼角（教材 P37 例题）
  //
  // 一副三角尺（30/60/90 和 45/45/90）能拼出的角是固定的七个：
  // 15、75、105、120、135、150、180。这个知识点的考法就两种 ——
  // 判断某个角拼不拼得出来；反过来，说出某个角是哪两个角拼的。
  // 所以拆成两个模板族：
  //   · familyTriangleExplore —— 探究题。第一次接触这个知识点先做它：
  //     七个得数一个一个亲手算出来，整张表是孩子自己搭起来的，不是背下来的。
  //     题面就给了"相加或相减"的搭法顺序（先加后减），顺序本身就是方法。
  //   · familyTriangleMake —— 两步式日常练习：先判断"能不能拼"，再找"怎么拼"。
  //     判断题是探针，答"能/不能"错在哪一边，归因就落在哪一边。
  var MAKEABLE = [
    { deg: 75, expr: '30° + 45°', a: 30, b: 45, op: '+' },
    { deg: 105, expr: '60° + 45°', a: 60, b: 45, op: '+' },
    { deg: 120, expr: '90° + 30°', a: 90, b: 30, op: '+' },
    { deg: 135, expr: '90° + 45°', a: 90, b: 45, op: '+' },
    { deg: 150, expr: '60° + 90°', a: 60, b: 90, op: '+' },
    { deg: 180, expr: '90° + 90°', a: 90, b: 90, op: '+' },
    { deg: 15, expr: '45° − 30°', a: 45, b: 30, op: '-' }
  ];
  // 这几个是拼不出来的，刻意挑了"看着很像"的：100、115、130 常被误以为能拼
  var UNMAKEABLE = [20, 50, 65, 80, 100, 115, 130, 145, 160, 170];

  function exploreDistractors(m, part) {
    return dedupeDistractors(part, [
      { value: m.op === '+' ? Math.abs(m.a - m.b) : m.a + m.b, tag: 'TRI_CALC' },
      { value: part + 10, tag: 'TRI_CALC' },
      { value: part - 10, tag: 'TRI_CALC' }
    ]);
  }

  function familyTriangleExplore(spec) {
    return {
      id: spec.id,
      kp: spec.kp,
      difficulty: spec.difficulty,
      shape: spec.shape,
      method: spec.method,
      gen: function () {
        // 七种拼法按固定顺序列出来，不打乱 —— 这是第一次搭表，不是考核。
        // 前六道是加法（核心是"哪两个角接在一起"），最后那道减法
        // （45−30=15，"两个角叠起来差多少"）单独当核心步骤：
        // 孩子如果只会加不会减，到这一步就会被问住，探针才有牙齿。
        var steps = MAKEABLE.map(function (m, i) {
          var part = m.op === '+' ? m.a + m.b : m.a - m.b;
          return {
            id: 'make' + i,
            tier: i === MAKEABLE.length - 1 ? 0 : 1,
            type: 'number',
            prompt: m.expr + ' = ?',
            answer: part,
            distractors: exploreDistractors(m, part),
            hint: m.op === '+'
              ? '两块尺各拿出一个角，贴着边接起来，从 ' + m.a + ' 往后数 ' + m.b + '。'
              : '把小的那个角叠在大的上面，对齐一条边，露出来的就是差。',
            teach: [m.expr + ' = ' + part + '°']
          };
        });
        return {
          stem: '一副三角尺上有 30°、45°、60°、90° 这些角。两块各取一个拼在一起（相加或相减），把每种拼法的得数都算出来，就能把能拼出的角一次找全。',
          steps: steps,
          facts: { kind: 'triangle-explore', expect: steps[steps.length - 1].answer }
        };
      }
    };
  }

  function familyTriangleMake(spec) {
    return {
      id: spec.id,
      kp: spec.kp,
      difficulty: spec.difficulty,
      shape: spec.shape,
      method: spec.method,
      gen: function (rng) {
        var m = MAKEABLE[pickInt(rng, 0, MAKEABLE.length - 1)];

        if (rng() < 0.6) {
          // —— 能拼出的角：第一步判断，第二步说出是哪一组拼出来的 ——
          var others = shuffle(rng, MAKEABLE.filter(function (x) { return x.deg !== m.deg; })).slice(0, 3);
          return {
            stem: '一副三角尺上的角是 30°、45°、60°、90°。两块各取一个拼一拼（相加或相减）。',
            steps: [
              {
                id: 'judge', tier: 1, type: 'choice',
                prompt: m.deg + '° 可以用一副三角尺拼出来吗？',
                // 选项值用 1 / 2：步骤答案必须是正整数，判分走 Number 相等。
                answer: 1,
                options: shuffle(rng, [
                  { value: 1, label: '能拼出来', tag: null },
                  { value: 2, label: '拼不出来', tag: 'MAKEABLE_MISSED' }
                ]),
                hint: '两块尺各挑一个角，加一加、减一减，看凑不凑得出它。',
                teach: [m.deg + '° = ' + m.expr + '，能拼出来']
              },
              {
                id: 'combo', tier: 0, type: 'choice',
                prompt: m.deg + '° 是用下面哪一组角拼出来的？',
                // 选项值就用各组的得数：这样"答对了"和"知道怎么拼"是同一件事，
                // facts.expect 也能继续对着程序算出的数判。
                answer: m.deg,
                options: shuffle(rng, [{ value: m.deg, label: m.expr, tag: null }].concat(
                  others.map(function (o) { return { value: o.deg, label: o.expr, tag: 'COMBO_WRONG' }; })
                )),
                hint: '把每个选项的得数算一算，哪一个正好是题目问的那个角？',
                teach: [
                  m.deg + '° = ' + m.expr,
                  others.map(function (o) { return o.expr + ' = ' + o.deg + '°'; }).join('，')
                ]
              }
            ],
            facts: { kind: 'triangle-make', deg: m.deg, expect: m.deg }
          };
        }

        // —— 拼不出的角：第一步判断，第二步在选项里认出真能拼出的那个 ——
        var pool = shuffle(rng, UNMAKEABLE);
        var deg = pool[0];
        var wrong = pool.slice(1, 4);
        return {
          stem: '一副三角尺上的角是 30°、45°、60°、90°。两块各取一个拼一拼（相加或相减）。',
          steps: [
            {
              id: 'judge', tier: 1, type: 'choice',
              prompt: deg + '° 可以用一副三角尺拼出来吗？',
              answer: 2,
              options: shuffle(rng, [
                { value: 1, label: '能拼出来', tag: 'CANNOT_MAKE' },
                { value: 2, label: '拼不出来', tag: null }
              ]),
              hint: '两块尺各挑一个角，把能拼出的挨个排一排，看它在不在这张表里。',
              teach: [deg + '° 不在能拼出的那七个角里，拼不出来']
            },
            {
              id: 'pick', tier: 0, type: 'choice',
              prompt: '下面哪个角可以用一副三角尺拼出来？',
              answer: m.deg,
              options: shuffle(rng, [{ value: m.deg, label: m.deg + '°', tag: null }].concat(
                wrong.map(function (v) { return { value: v, label: v + '°', tag: 'CANNOT_MAKE' }; })
              )),
              hint: '先把能拼的都列出来：30+45、60+45、90+30、90+45、60+90、90+90、45−30。',
              teach: [
                '一副三角尺能拼出：15°、75°、105°、120°、135°、150°、180°',
                m.deg + '° = ' + m.expr + '，所以拼得出来'
              ]
            }
          ],
          facts: { kind: 'triangle-make-no', deg: deg, expect: m.deg }
        };
      }
    };
  }

  /* ============================ 第三单元 相交与平行 ============================ */
  // 这一单元最容易错的地方不是"不会画"，而是**把相交当成垂直**：
  // 四年级刚接触垂直，看到两条线交叉就喊"垂直"，忘了还要成 90°。
  // 所以题目刻意一半出直角、一半出斜角，让这个混淆点暴露出来。
  //
  // 选择题的 value 一律用数字 —— 判分是 Number(value) === Number(answer)，
  // 传字符串会变成 NaN，那道题永远判不对。

  function familyPerpJudge(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var isRight = rng() < 0.5;
        var pool = [30, 45, 60, 75, 100, 120, 135, 150];
        var deg = isRight ? 90 : pool[pickInt(rng, 0, pool.length - 1)];

        return {
          stem: '两条直线相交，其中一个角是 ' + deg + '°，这两条直线的关系是？',
          steps: [
            {
              id: 'is-right', tier: 1, type: 'choice',
              prompt: '这个角是直角吗？',
              // 选项值用 1 / 2，不用 1 / 0：步骤答案要求为正整数，
              // 一个答案为 0 的步骤既不合规范，也会被"所有步骤答案为正"这条校验拦下。
              answer: isRight ? 1 : 2,
              options: shuffle(rng, [
                { value: 1, label: '是直角（90°）', tag: isRight ? null : 'INTERSECT_AS_PERP' },
                { value: 2, label: '不是直角', tag: isRight ? 'PERP_NOT_RECOGNIZED' : null }
              ]),
              hint: '直角是方方正正的 90°。',
              teach: [deg + '° ' + (isRight ? '正好是 90°，是直角' : '不是 90°，不是直角')]
            },
            {
              id: 'final', tier: 0, type: 'choice',
              prompt: '它们是什么关系？',
              answer: isRight ? 1 : 2,
              options: shuffle(rng, [
                { value: 1, label: '互相垂直', tag: isRight ? null : 'INTERSECT_AS_PERP' },
                { value: 2, label: '相交但不垂直', tag: isRight ? 'PERP_NOT_RECOGNIZED' : null },
                { value: 3, label: '互相平行', tag: 'PARALLEL_AS_INTERSECT' }
              ]),
              hint: '相交成直角才叫互相垂直；只是交叉在一起不算。',
              teach: [
                '两条直线相交成 ' + deg + '°',
                deg === 90 ? '90° 是直角，所以这两条直线互相垂直'
                  : '不是 90°，所以只是相交，不垂直'
              ]
            }
          ],
          facts: { kind: 'perp-judge', deg: deg, isRight: isRight, expect: isRight ? 1 : 2 }
        };
      }
    };
  }

  function familyParallelJudge(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var isParallel = rng() < 0.5;
        return {
          stem: isParallel
            ? '在同一个平面内有 2 条直线，无论怎么延长都不会相交，这两条直线（　　）。'
            : '在同一个平面内有 2 条直线，延长之后会相交，这两条直线（　　）。',
          steps: [
            {
              // 这一步是必须的：平行判断只有一个最终步骤的话，
              // 支架一撤这道题就"光秃秃"地只剩一个问题，孩子没有任何抓手。
              id: 'how', tier: 1, type: 'choice',
              prompt: '判断两条直线是不是平行，要看什么？',
              answer: 1,
              options: shuffle(rng, [
                { value: 1, label: '把它们延长，看会不会相交', tag: null },
                { value: 2, label: '看它们是不是一样长', tag: 'PARALLEL_AS_INTERSECT' },
                { value: 3, label: '看它们有没有垂直', tag: 'INTERSECT_AS_PERP' }
              ]),
              hint: '平行不看长短，也不看垂不垂直 —— 只看延长后会不会相交。',
              teach: ['判断平行：同一平面内，延长后永远不相交。']
            },
            {
              id: 'final', tier: 0, type: 'choice',
              prompt: '它们是什么关系？',
              answer: isParallel ? 1 : 2,
              options: shuffle(rng, [
                { value: 1, label: '互相平行', tag: isParallel ? null : 'PARALLEL_AS_INTERSECT' },
                { value: 2, label: '相交', tag: isParallel ? 'PARALLEL_AS_INTERSECT' : null },
                { value: 3, label: '互相垂直', tag: 'INTERSECT_AS_PERP' }
              ]),
              hint: '平行要同时满足两个条件：在同一平面内、延长后永远不相交。',
              teach: [
                isParallel
                  ? '同一平面内 + 延长后永不相交 = 互相平行'
                  : '延长之后会相交，那就不是平行，是相交'
              ]
            }
          ],
          facts: { kind: 'parallel-judge', isParallel: isParallel, expect: isParallel ? 1 : 2 }
        };
      }
    };
  }

  // 点到直线的距离：垂线段最短。
  // 这一条是后面学三角形高、平行四边形高的地基，概念不清会一路错下去。
  function familyPerpDistance(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var d = pickInt(rng, 3, 12);                 // 垂直线段（最短）
        var a = d + pickInt(rng, 1, 4);
        var b = d + pickInt(rng, 5, 9);
        return {
          stem: '从点 P 向直线 l 画了 3 条线段：与直线垂直的那条长 ' + d +
            ' 厘米，另外两条斜着的长 ' + a + ' 厘米和 ' + b + ' 厘米。点 P 到直线 l 的距离是多少？',
          steps: [
            {
              id: 'which', tier: 1, type: 'choice',
              prompt: '点 P 到直线 l 的距离，指的是哪一条线段的长度？',
              answer: 1,
              options: shuffle(rng, [
                { value: 1, label: '与直线垂直的那条', tag: null },
                { value: 2, label: '最长的那条', tag: 'DISTANCE_CONFUSE' },
                { value: 3, label: '随便哪一条都行', tag: 'DISTANCE_CONFUSE' }
              ]),
              hint: '垂线段最短 —— 距离指的是这一条。',
              teach: ['距离指的是垂直线段的长度，不是随便连一条斜线。']
            },
            {
              id: 'final', tier: 0, type: 'choice',
              prompt: '点 P 到直线 l 的距离是多少厘米？',
              answer: d,
              options: shuffle(rng, [
                { value: d, label: d + ' 厘米', tag: null },
                { value: a, label: a + ' 厘米', tag: 'DISTANCE_CONFUSE' },
                { value: b, label: b + ' 厘米', tag: 'DISTANCE_CONFUSE' }
              ]),
              hint: '先找出与直线垂直的那条，它的长度就是距离。',
              teach: ['垂直的那条长 ' + d + ' 厘米，所以点 P 到直线 l 的距离是 ' + d + ' 厘米。']
            }
          ],
          facts: { kind: 'perp-distance', d: d, expect: d }
        };
      }
    };
  }

  /* ============================ 第四单元 因数中间有 0 ============================ */
  // 末尾有 0 可以用"数 0 补回去"，中间有 0 不行 —— 中间的 0 占着数位，
  // 每一位都要乘到。孩子最常见的错是把 306 当成 36 来算。
  function familyMiddleZero(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var h = pickInt(rng, 2, 9);
        var u = pickInt(rng, 1, 9);
        var a = h * 100 + u;              // 十位固定为 0，如 306
        // 乘数的个位不能是 0：否则"用个位去乘"那一步会算出 0，
        // 一个 0 分的步骤既没意义，也会让"步骤答案必须为正"这条校验挂掉。
        var b = pickCore(rng, 12, 49);
        var bu = b % 10, bt = Math.floor(b / 10);
        var p1 = a * bu;                  // 个位部分
        var p2 = a * bt * 10;             // 十位部分（末尾补 0）
        var answer = p1 + p2;
        var skipZero = (h * 10 + u) * b;  // 把中间的 0 漏掉：306 → 36

        return {
          stem: a + ' × ' + b + ' = ?',
          steps: [
            {
              id: 'part1', tier: 2, type: 'number',
              prompt: a + ' × ' + bu + ' = ?',
              answer: p1, distractors: [],
              hint: '先用个位去乘。' + a + ' 中间的 0 也要乘到。',
              teach: [a + ' × ' + bu + ' = ' + p1]
            },
            {
              id: 'part2', tier: 1, type: 'number',
              prompt: a + ' × ' + (bt * 10) + ' = ?',
              answer: p2,
              distractors: dedupeDistractors(p2, [
                { value: a * bt, tag: 'PART_NO_SHIFT' },
                { value: skipZero, tag: 'MID_ZERO_SKIP' }
              ]),
              hint: '用十位去乘，结果末尾要补一个 0。',
              teach: [a + ' × ' + bt + ' = ' + (a * bt) + '，末尾补一个 0 → ' + p2]
            },
            {
              id: 'final', tier: 0, type: 'number',
              prompt: a + ' × ' + b + ' = ?',
              answer: answer,
              distractors: dedupeDistractors(answer, [
                { value: skipZero, tag: 'MID_ZERO_SKIP' },
                { value: p1 + a * bt, tag: 'PART_NO_SHIFT' },
                { value: answer + Math.max(2, Math.round(answer * 0.02)), tag: 'PART_SUM' }
              ]),
              hint: '把两部分加起来。',
              teach: [
                '① ' + a + ' × ' + bu + ' = ' + p1,
                '② ' + a + ' × ' + (bt * 10) + ' = ' + p2,
                '③ ' + p1 + ' + ' + p2 + ' = ' + answer,
                '④ ' + a + ' 中间的 0 占着十位，每一位都要乘到'
              ]
            }
          ],
          facts: { kind: 'middle-zero', a: a, b: b, expect: answer }
        };
      }
    };
  }

  // 族 I-2：因数中间有 0 —— 最浅一层（302 × 3）
  //
  // 原来这个知识点最浅的一道就要 306 × 13：中间的 0 要乘两遍（个位一遍、十位一遍），
  // 还要处理两部分相加，等于把"0 也要乘"和"两位数乘法怎么拆"两件事一起压上。
  // 教案在这一课写的是"0×8=0，必须算，不能漏掉"—— 那是单独的一件事，
  // 所以先给一位数乘数，让"十位上是 0"这一问孤零零地站在那里。
  //
  // 乘数刻意只取 2、3，个位的积也不满十（个位数取 1~3）：
  // 一有进位，"0 乘几得几"就会和进位混在一起，那就不再是这一档要练的东西了。
  function familyMiddleZeroEasy(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var b = pickInt(rng, 2, 3);
        var h = pickInt(rng, 2, Math.floor(9 / b));   // 百位 × 乘数不满十
        var u = pickInt(rng, 1, Math.floor(9 / b));   // 个位 × 乘数也不满十
        var a = h * 100 + u;               // 十位固定是 0，如 302
        var answer = a * b;
        var skipZero = (h * 10 + u) * b;   // 跳过十位：302 → 32
        var zeroAsA = answer + b * 10;     // 十位写成了 b（以为 0 × 3 得 3）

        return {
          stem: a + ' × ' + b + ' = ?',
          steps: [
            {
              id: 'zero',
              tier: 1,
              type: 'choice',
              prompt: a + ' 的十位上是 0。算 ' + a + ' × ' + b + ' 的时候，这一位怎么办？',
              answer: 1,
              options: shuffle(rng, [
                { value: 1, label: '照样要乘：0 × ' + b + ' = 0，积的十位写 0', tag: null },
                { value: 2, label: '不用乘，直接把百位上的数落下来', tag: 'MID_ZERO_SKIP' },
                { value: 3, label: '0 × ' + b + ' 得 ' + b + '，十位写 ' + b, tag: 'ZERO_TIMES_ANY' }
              ]),
              hint: '0 和任何数相乘都得 0。这一位即使得 0，也占着一个位置。',
              teach: ['0 × ' + b + ' = 0，' + a + ' 的十位乘完还是 0，这个 0 占着数位']
            },
            {
              id: 'final',
              tier: 0,
              type: 'number',
              prompt: a + ' × ' + b + ' = ?',
              answer: answer,
              distractors: dedupeDistractors(answer, [
                { value: skipZero, tag: 'MID_ZERO_SKIP' },
                { value: zeroAsA, tag: 'ZERO_TIMES_ANY' }
              ]),
              hint: '从个位起一位一位地乘：' + u + ' × ' + b + '，再 0 × ' + b + '，再 ' + h + ' × ' + b + '。',
              teach: [
                '① 个位：' + u + ' × ' + b + ' = ' + (u * b),
                '② 十位：0 × ' + b + ' = 0',
                '③ 百位：' + h + ' × ' + b + ' = ' + (h * b),
                '④ ' + a + ' × ' + b + ' = ' + answer + '（十位的 0 要占着，不能不写）'
              ]
            }
          ],
          facts: { kind: 'middle-zero-easy', a: a, b: b, expect: answer }
        };
      }
    };
  }

  /* ============================ 第五单元 常见的数量关系 ============================ */
  // 这一单元的难点不是计算，是**认出关系式**：看见两个数就乘，
  // 因为"乘法"是刚学的，而"求一份是多少"要用除法，反倒被忘了。
  // 所以每道题都先让他选关系式 —— 选错了错因就落在关系式上，
  // 不会被记成"算错了"，家长看到的建议也就对得上。

  function familyPriceQty(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var price = spec.price(rng);
        var qty = spec.qty(rng);
        var total = price * qty;
        var ask = spec.ask;
        var REL = { total: 1, price: 2, qty: 3 };

        var stem, answer, unit, relAnswer, distractors, teach;
        if (ask === 'total') {
          stem = '一本笔记本 ' + price + ' 元，买 ' + qty + ' 本一共要多少元？';
          answer = total; unit = ' 元'; relAnswer = REL.total;
          distractors = [
            { value: price + qty, tag: 'QUANTITY_WRONG' },
            { value: total * 10, tag: 'QUANTITY_WRONG' }
          ];
          teach = ['单价 × 数量 = 总价', price + ' × ' + qty + ' = ' + total + '（元）'];
        } else if (ask === 'price') {
          stem = '买 ' + qty + ' 本笔记本一共花了 ' + total + ' 元，每本多少元？';
          answer = price; unit = ' 元'; relAnswer = REL.price;
          distractors = [
            { value: total * qty, tag: 'DIV_MUL_REVERSE' },
            { value: total - qty, tag: 'QUANTITY_WRONG' }
          ];
          teach = ['总价 ÷ 数量 = 单价', total + ' ÷ ' + qty + ' = ' + price + '（元）'];
        } else {
          stem = '每本笔记本 ' + price + ' 元，带 ' + total + ' 元能买几本？';
          answer = qty; unit = ' 本'; relAnswer = REL.qty;
          distractors = [
            { value: total * price, tag: 'DIV_MUL_REVERSE' },
            { value: total - price, tag: 'QUANTITY_WRONG' }
          ];
          teach = ['总价 ÷ 单价 = 数量', total + ' ÷ ' + price + ' = ' + qty + '（本）'];
        }

        return {
          stem: stem,
          steps: [
            {
              id: 'relation', tier: 1, type: 'choice',
              prompt: '这道题用哪个关系式？',
              answer: relAnswer,
              options: shuffle(rng, [
                { value: 1, label: '单价 × 数量 = 总价', tag: ask === 'total' ? null : 'RELATION_REVERSE' },
                { value: 2, label: '总价 ÷ 数量 = 单价', tag: ask === 'price' ? null : 'RELATION_REVERSE' },
                { value: 3, label: '总价 ÷ 单价 = 数量', tag: ask === 'qty' ? null : 'RELATION_REVERSE' }
              ]),
              hint: '先看要求的是哪一个量，再选关系式。',
              teach: teach
            },
            {
              id: 'final', tier: 0, type: 'number',
              prompt: '答案是多少' + unit + '？',
              answer: answer,
              distractors: dedupeDistractors(answer, distractors),
              hint: '按你选的那个关系式算。',
              teach: teach
            }
          ],
          facts: { kind: 'price-qty', ask: ask, price: price, qty: qty, total: total, expect: answer }
        };
      }
    };
  }

  function familySpeedTime(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var v = spec.speed(rng);
        var t = spec.hours(rng);
        var s = v * t;
        var ask = spec.ask;
        var REL = { dist: 1, speed: 2, time: 3 };
        var needConvert = spec.convert || false;

        // 需要换算的题型（速度按"每小时"给，时间却给"分钟"）：
        // 这一类的错因几乎全是"没换单位就直接乘"，单独做成一个变体。
        var minutes = t * 60;

        var stem, answer, unit, relAnswer, distractors, teach, extraStep = null;
        if (ask === 'dist') {
          stem = needConvert
            ? '一辆车每小时行 ' + v + ' 千米，行了 ' + minutes + ' 分钟，一共行了多少千米？'
            : '一辆车每小时行 ' + v + ' 千米，行了 ' + t + ' 小时，一共行了多少千米？';
          answer = s; unit = ' 千米'; relAnswer = REL.dist;
          distractors = needConvert
            ? [{ value: v * minutes, tag: 'UNIT_MISMATCH' }]
            : [{ value: v + t, tag: 'QUANTITY_WRONG' }, { value: s + v, tag: 'QUANTITY_WRONG' }];
          teach = ['速度 × 时间 = 路程'];
          teach.push(needConvert
            ? minutes + ' 分钟 = ' + t + ' 小时，' + v + ' × ' + t + ' = ' + s + '（千米）'
            : v + ' × ' + t + ' = ' + s + '（千米）');
        } else if (ask === 'speed') {
          stem = '一辆车 ' + t + ' 小时行了 ' + s + ' 千米，平均每小时行多少千米？';
          answer = v; unit = ' 千米/时'; relAnswer = REL.speed;
          distractors = [
            { value: s * t, tag: 'DIV_MUL_REVERSE' },
            { value: s - t, tag: 'QUANTITY_WRONG' }
          ];
          teach = ['路程 ÷ 时间 = 速度', s + ' ÷ ' + t + ' = ' + v + '（千米/时）'];
        } else {
          stem = '一辆车每小时行 ' + v + ' 千米，行 ' + s + ' 千米需要多少小时？';
          answer = t; unit = ' 小时'; relAnswer = REL.time;
          distractors = [
            { value: s * v, tag: 'DIV_MUL_REVERSE' },
            { value: s - v, tag: 'QUANTITY_WRONG' }
          ];
          teach = ['路程 ÷ 速度 = 时间', s + ' ÷ ' + v + ' = ' + t + '（小时）'];
        }

        if (needConvert) {
          extraStep = {
            id: 'convert', tier: 2, type: 'number',
            prompt: minutes + ' 分钟 = ? 小时',
            answer: t, distractors: [{ value: minutes, tag: 'UNIT_MISMATCH' }],
            hint: '1 小时 = 60 分钟，分钟换成小时要除以 60。',
            teach: [minutes + ' ÷ 60 = ' + t + '（小时）']
          };
        }

        var steps = [];
        if (extraStep) steps.push(extraStep);
        steps.push({
          id: 'relation', tier: 1, type: 'choice',
          prompt: '这道题用哪个关系式？',
          answer: relAnswer,
          options: shuffle(rng, [
            { value: 1, label: '速度 × 时间 = 路程', tag: ask === 'dist' ? null : 'RELATION_REVERSE' },
            { value: 2, label: '路程 ÷ 时间 = 速度', tag: ask === 'speed' ? null : 'RELATION_REVERSE' },
            { value: 3, label: '路程 ÷ 速度 = 时间', tag: ask === 'time' ? null : 'RELATION_REVERSE' }
          ]),
          hint: '先看要求的是哪一个量。',
          teach: teach
        });
        steps.push({
          id: 'final', tier: 0, type: 'number',
          prompt: '答案是多少' + unit + '？',
          answer: answer,
          distractors: dedupeDistractors(answer, distractors),
          hint: '速度和时间的单位要对上，再套关系式。',
          teach: teach
        });

        return {
          stem: stem,
          steps: steps,
          facts: { kind: 'speed-time', ask: ask, v: v, t: t, s: s, expect: answer }
        };
      }
    };
  }

  /* ============================ 第六单元 长方形、正方形的面积 ============================ */
  // 这一单元有两个坑，题目是照着坑设计的：
  //  1. **面积和周长分不清** —— 干扰项里一定放一个"周长"的答案，
  //     选了它错因就是 AREA_PERIMETER，而不是笼统的"算错了"。
  //  2. **面积单位进率是 100 不是 10** —— 长度单位刚学完（进率 10），
  //     孩子会顺手把 100 写成 10，所以干扰项里也一定放一个"差 10 倍"的值。

  function familyAreaUnit(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var rate = spec.rate;                 // 100 或 10000
        var k = pickInt(rng, spec.kMin, spec.kMax);
        var answer, stem, distractors;
        if (spec.reverse) {
          // 小单位 → 大单位：除以进率
          answer = k;
          stem = (k * rate) + ' ' + spec.to + ' = （　）' + spec.from;
          distractors = [
            { value: k * rate * rate, tag: 'UNIT_CONVERT_DIR' },
            { value: k * 10, tag: 'AREA_UNIT_RATE' }
          ];
        } else {
          answer = k * rate;
          stem = k + ' ' + spec.from + ' = （　）' + spec.to;
          distractors = [
            { value: k * 10, tag: 'AREA_UNIT_RATE' },
            { value: Math.max(1, Math.round(k / 10)), tag: 'UNIT_CONVERT_DIR' }
          ];
        }
        return {
          stem: stem,
          steps: [
            {
              id: 'rate', tier: 1, type: 'choice',
              prompt: spec.from + ' 和 ' + spec.to + ' 之间的进率是多少？',
              answer: rate,
              options: shuffle(rng, [
                { value: 10, label: '10', tag: 'AREA_UNIT_RATE' },
                { value: 100, label: '100', tag: rate === 100 ? null : 'AREA_UNIT_RATE' },
                { value: 10000, label: '10000', tag: rate === 10000 ? null : 'AREA_UNIT_RATE' }
              ]),
              hint: '面积单位的进率是"长度进率的平方"：把相邻长度单位之间的那个进率，自己乘一次。',
              teach: ['1 ' + spec.from + ' = ' + rate + ' ' + spec.to]
            },
            {
              id: 'final', tier: 0, type: 'number',
              prompt: '括号里填多少？',
              answer: answer,
              distractors: dedupeDistractors(answer, distractors),
              hint: spec.reverse ? '小单位换大单位要除以进率。' : '大单位换小单位要乘进率。',
              teach: [
                '1 ' + spec.from + ' = ' + rate + ' ' + spec.to,
                (spec.reverse ? (k * rate) + ' ÷ ' + rate : k + ' × ' + rate) + ' = ' + answer
              ]
            }
          ],
          facts: { kind: 'area-unit', rate: rate, k: k, expect: answer }
        };
      }
    };
  }

  function familyRectArea(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var a = spec.long(rng);
        var b = spec.wide(rng);
        // 长和宽撞在一起时**再抽一次**：题干写的是"长方形"，长宽相等它就是正方形了，
        // 孩子会愣一下（"这不是正方形吗？"），而这一愣正好卡在本来最该拿分的口算题上。
        // 抽了还是撞（两个范围都只有一个数）就认了 —— 那种情况下题面本身没有第二种读法。
        var guard = 0;
        while (a === b && guard < 20) { b = spec.wide(rng); guard++; }
        var area = a * b;
        var perimeter = (a + b) * 2;
        var ask = spec.ask;   // 'area' | 'side'
        var answer, stem, distractors, unit;

        if (ask === 'side') {
          // 已知面积和一条边，求另一条边：面积 ÷ 宽
          answer = a; unit = ' 厘米';
          stem = '一个长方形的面积是 ' + area + ' 平方厘米，宽是 ' + b + ' 厘米，长是多少厘米？';
          distractors = [
            { value: area * b, tag: 'DIV_MUL_REVERSE' },
            { value: area - b, tag: 'QUANTITY_WRONG' }
          ];
        } else {
          answer = area; unit = ' 平方厘米';
          stem = '一个长方形长 ' + a + ' 厘米，宽 ' + b + ' 厘米，它的面积是多少平方厘米？';
          distractors = [
            { value: perimeter, tag: 'AREA_PERIMETER' },
            { value: a + b, tag: 'AREA_PERIMETER' }
          ];
        }

        return {
          stem: stem,
          steps: [
            {
              id: 'which', tier: 1, type: 'choice',
              prompt: '这道题要用哪个公式？',
              answer: ask === 'side' ? 2 : 1,
              options: shuffle(rng, [
                { value: 1, label: '面积 = 长 × 宽', tag: ask === 'side' ? 'RELATION_REVERSE' : null },
                { value: 2, label: '长 = 面积 ÷ 宽', tag: ask === 'side' ? null : 'RELATION_REVERSE' },
                { value: 3, label: '周长 = （长 + 宽）× 2', tag: 'AREA_PERIMETER' }
              ]),
              hint: '先确认题目问的是面积还是周长。',
              teach: ['长方形的面积 = 长 × 宽']
            },
            {
              id: 'final', tier: 0, type: 'number',
              prompt: '答案是多少' + unit + '？',
              answer: answer,
              distractors: dedupeDistractors(answer, distractors),
              hint: '面积用"长 × 宽"，别做成周长。',
              teach: ask === 'side'
                ? ['面积 ÷ 宽 = 长', area + ' ÷ ' + b + ' = ' + a + '（厘米）']
                : ['长 × 宽 = 面积', a + ' × ' + b + ' = ' + area + '（平方厘米）']
            }
          ],
          facts: { kind: 'rect-area', a: a, b: b, area: area, expect: answer }
        };
      }
    };
  }

  function familySquareArea(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var s = spec.side(rng);
        var area = s * s;
        return {
          stem: '一个正方形的边长是 ' + s + ' 厘米，它的面积是多少平方厘米？',
          steps: [
            {
              id: 'which', tier: 1, type: 'choice',
              prompt: '正方形的面积怎么算？',
              answer: 1,
              options: shuffle(rng, [
                { value: 1, label: '边长 × 边长', tag: null },
                { value: 2, label: '边长 × 2', tag: 'SIDE_SQUARE_CONFUSE' },
                { value: 3, label: '边长 × 4', tag: 'AREA_PERIMETER' }
              ]),
              hint: '边长 × 4 那是周长。面积是"铺满有多大"。',
              teach: ['正方形的面积 = 边长 × 边长']
            },
            {
              id: 'final', tier: 0, type: 'number',
              prompt: '面积是多少平方厘米？',
              answer: area,
              distractors: dedupeDistractors(area, [
                { value: s * 2, tag: 'SIDE_SQUARE_CONFUSE' },
                { value: s * 4, tag: 'AREA_PERIMETER' }
              ]),
              hint: s + ' × ' + s + '，不是 ' + s + ' × 2。',
              teach: [s + ' × ' + s + ' = ' + area + '（平方厘米）']
            }
          ],
          facts: { kind: 'square-area', s: s, area: area, expect: area }
        };
      }
    };
  }

  /* ============================ 第七单元 条形统计图 ============================ */
  // 这是全册唯一一个"读图"的知识点，题目形态和前面都不一样：
  // 数据不是算出来的，是**从图上看出来的**。所以图形数据（figure）跟着题目走，
  // 由界面照着画出来 —— 引擎这边只负责保证"图上标的数"和"正确答案"是同一份。
  //
  // 刻意让每项的格数互不相同：出现并列时"哪个最多"就有两个正确答案，
  // 那不是孩子的错，是题目出错了。

  function familyBarChart(spec) {
    var NAMES = ['苹果', '香蕉', '橘子', '梨', '葡萄', '桃子'];
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var unitPerCell = spec.unitPerCell(rng);
        var n = spec.itemCount || 4;
        var picked = shuffle(rng, NAMES).slice(0, n);

        // 格数不重复，保证"最多""最少"都唯一
        var pool = [];
        for (var c = spec.cellsMin; c <= spec.cellsMax; c++) pool.push(c);
        var chosen = shuffle(rng, pool).slice(0, n);

        var items = picked.map(function (name, i) {
          return { label: name, cells: chosen[i], value: chosen[i] * unitPerCell };
        });

        var maxIdx = 0, minIdx = 0;
        items.forEach(function (it, i) {
          if (it.value > items[maxIdx].value) maxIdx = i;
          if (it.value < items[minIdx].value) minIdx = i;
        });
        var total = items.reduce(function (s, it) { return s + it.value; }, 0);
        var ask = spec.ask;

        // "最多的比最少的 2 倍还多多少"这一问要成立，最高那根必须真的大于最低那根的 2 倍。
        // 随机取到的格数不满足时把这两根拉到两头（用格数范围的两端），
        // 而不是生成完再挑题 —— 挑剩下的题会越挑越偏。
        if (ask === 'twice-diff' && items[maxIdx].value <= items[minIdx].value * 2) {
          items[maxIdx].cells = spec.cellsMax;
          items[minIdx].cells = spec.cellsMin;
          items.forEach(function (it) { it.value = it.cells * unitPerCell; });
          maxIdx = 0; minIdx = 0;   // 拉完之后"最多/最少"可能换了人
          items.forEach(function (it, i) {
            if (it.value > items[maxIdx].value) maxIdx = i;
            if (it.value < items[minIdx].value) minIdx = i;
          });
          total = items.reduce(function (s, it) { return s + it.value; }, 0);
        }

        var finalStep;
        if (ask === 'max') {
          finalStep = {
            id: 'final', tier: 0, type: 'choice',
            prompt: '哪一种最多？',
            answer: maxIdx + 1,
            options: shuffle(rng, items.map(function (it, i) {
              return { value: i + 1, label: it.label, tag: i === maxIdx ? null : 'COMPARE_WRONG' };
            })),
            hint: '找最高的那根，再看它对应横轴上哪一栏。',
            teach: ['最高的是「' + items[maxIdx].label + '」，' +
              items[maxIdx].cells + ' 格 × ' + unitPerCell + ' = ' + items[maxIdx].value + ' 个']
          };
        } else if (ask === 'diff') {
          var diff = items[maxIdx].value - items[minIdx].value;
          finalStep = {
            id: 'final', tier: 0, type: 'number',
            prompt: '最多的比最少的多多少个？',
            answer: diff,
            distractors: dedupeDistractors(diff, [
              { value: items[maxIdx].cells - items[minIdx].cells, tag: 'READ_VALUE_WRONG' },
              { value: items[maxIdx].value + items[minIdx].value, tag: 'COMPARE_WRONG' }
            ]),
            hint: '先分别算出最多和最少各多少个，再相减。',
            teach: [
              '最多：' + items[maxIdx].label + ' ' + items[maxIdx].value + ' 个',
              '最少：' + items[minIdx].label + ' ' + items[minIdx].value + ' 个',
              '相差：' + items[maxIdx].value + ' − ' + items[minIdx].value + ' = ' + diff
            ]
          };
        } else if (ask === 'sum') {
          finalStep = {
            id: 'final', tier: 0, type: 'number',
            prompt: '这 ' + n + ' 种一共多少个？',
            answer: total,
            distractors: dedupeDistractors(total, [
              { value: items.reduce(function (s, it) { return s + it.cells; }, 0), tag: 'READ_VALUE_WRONG' },
              { value: total - items[minIdx].value, tag: 'SUM_WRONG' }
            ]),
            hint: '每一项都要算进去，一项一项加，别漏。',
            teach: [
              items.map(function (it) { return it.label + ' ' + it.value; }).join('，'),
              '一共 ' + total + ' 个'
            ]
          };
        } else if (ask === 'twice-diff') {
          // 拓展档：最多的比最少的 2 倍还多多少。
          // 它比"相差多少"多出来的不是计算量，是**要把两个关系接起来**：
          // 先读出一栏、把它翻倍，再拿另一栏去比 —— 而"翻倍的那一栏是最少的那根"
          // 这句话题里没说，得自己从图上认出来。
          var big = items[maxIdx], small = items[minIdx];
          var twice = small.value * 2;
          var gap = big.value - twice;
          finalStep = {
            id: 'final', tier: 0, type: 'number',
            prompt: '最多的比最少的 2 倍还多多少个？',
            answer: gap,
            distractors: dedupeDistractors(gap, [
              { value: big.value - small.value, tag: 'COMPARE_WRONG' },        // 忘了"2 倍"
              { value: big.value + twice, tag: 'COMPARE_WRONG' },              // 比多做成加起来
              { value: big.cells - small.cells * 2, tag: 'READ_VALUE_WRONG' }  // 拿格数当个数
            ]),
            hint: '先把最少的那一栏乘 2，再用最多的那一栏减去它。',
            teach: [
              '最少的是「' + small.label + '」：' + small.cells + ' 格 × ' + unitPerCell + ' = ' + small.value + '（个）',
              '它的 2 倍：' + small.value + ' × 2 = ' + twice + '（个）',
              '最多的是「' + big.label + '」：' + big.value + ' 个，' + big.value + ' − ' + twice + ' = ' + gap + '（个）'
            ]
          };
        } else {
          var target = items[0];
          finalStep = {
            id: 'final', tier: 0, type: 'number',
            prompt: '「' + target.label + '」有多少个？',
            answer: target.value,
            distractors: dedupeDistractors(target.value, [
              { value: target.cells, tag: 'READ_VALUE_WRONG' },
              { value: target.value + unitPerCell, tag: 'READ_VALUE_WRONG' }
            ]),
            hint: '先看「' + target.label + '」的条形有几格，再乘每格代表的数量。',
            teach: [target.cells + ' 格 × ' + unitPerCell + ' = ' + target.value + '（个）']
          };
        }

        return {
          stem: '看图回答下面的问题（一共 ' + n + ' 种）。',
          figure: { type: 'bar', unitPerCell: unitPerCell, items: items },
          steps: [
            {
              id: 'scale', tier: 1, type: 'number',
              prompt: '纵轴上一格代表多少个？',
              answer: unitPerCell,
              distractors: dedupeDistractors(unitPerCell, [
                { value: unitPerCell * 10, tag: 'AXIS_SCALE_WRONG' },
                { value: unitPerCell === 1 ? 2 : 1, tag: 'AXIS_SCALE_WRONG' }
              ]),
              hint: '看纵轴上相邻两个刻度相差多少。这一格看错，后面全错。',
              teach: ['一格 = ' + unitPerCell + ' 个']
            },
            finalStep
          ],
          facts: { kind: 'bar-chart', ask: ask, unitPerCell: unitPerCell, expect: finalStep.answer }
        };
      }
    };
  }

  /* ============================ 第四单元 估算的应用题 ============================ */
  // 原来的估算题是"48 × 19 ≈ ?"，孩子会老老实实算出 912 再写上去 ——
  // 那不是估算，是精算。放到"买东西大约花多少"这种真实场景里，
  // 他就没法精算（也不需要），只能用凑整。
  function familyEstimateApply(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var a = spec.a(rng);                       // 每箱的数量
        var b = spec.b(rng);                       // 箱数
        var aR = Math.round(a / 10) * 10;
        var bR = Math.round(b / 10) * 10;
        var estimate = aR * bR;
        var exact = a * b;

        return {
          stem: '学校买 ' + b + ' 箱粉笔，每箱 ' + a + ' 支，大约一共多少支？',
          steps: [
            {
              id: 'round', tier: 1, type: 'choice',
              prompt: '估算时这两个数分别看成多少？',
              answer: 1,
              options: shuffle(rng, [
                { value: 1, label: aR + ' 和 ' + bR, tag: null },
                { value: 2, label: a + ' 和 ' + bR, tag: 'HALF_ROUNDED' },
                { value: 3, label: aR + ' 和 ' + b, tag: 'HALF_ROUNDED' }
              ]),
              hint: '估算要**两个**数都凑成整十数，只凑一个结果会偏。',
              teach: [a + ' ≈ ' + aR + '，' + b + ' ≈ ' + bR]
            },
            {
              id: 'final', tier: 0, type: 'number',
              prompt: '大约一共多少支？',
              answer: estimate,
              distractors: dedupeDistractors(estimate, [
                { value: exact, tag: 'EXACT_NOT_ESTIMATE' },
                { value: a * bR, tag: 'HALF_ROUNDED' },
                { value: aR * b, tag: 'HALF_ROUNDED' }
              ]),
              hint: '用凑整后的两个整十数相乘。题目问"大约"，不用算精确值。',
              teach: [aR + ' × ' + bR + ' = ' + estimate + '（支）']
            }
          ],
          facts: { kind: 'estimate-apply', isEstimate: true, a: a, b: b, answer: estimate }
        };
      }
    };
  }

  /* ==================== 第四单元 探索规律：积的变化规律（教材 P52）==================== */
  // 教案（《积的变化规律》第1课时）把这一课拆成两条：
  //   ① 两个乘数同时乘（或除以）同一个不為 0 的数，积要乘（或除以）这个数两回；
  //   ② 一个乘数乘几、另一个乘数除以相同的数，积不变。
  // 教材的例1 是填表：从左往右看是"都乘"，从右往左看是"都除以" —— 同一个表两种读法，
  // 所以"都除以"单独做成挑战档，而不是把它当成"都乘"的镜像顺手带过。
  //
  // 这个族最关键的一点：答案由程序**直接乘出来**（askA × askB），
  // 而题目要求孩子用规律**推**出来。两者必须相等 —— 这就是规律有没有被用对的检验，
  // 测试里靠 facts.expect 守这条（见 tests/engine.test.js 第 1 条）。
  var SCALE_CODE = { SAME: 1, MUL_K: 2, MUL_KK: 3, DIV_K: 4, DIV_KK: 5 };

  function scaleLabel(k, code) {
    if (code === SCALE_CODE.SAME) return '不变';
    if (code === SCALE_CODE.MUL_K) return '乘 ' + k;
    if (code === SCALE_CODE.MUL_KK) return '乘 ' + (k * k);
    if (code === SCALE_CODE.DIV_K) return '除以 ' + k;
    return '除以 ' + (k * k);
  }

  function familyProductRule(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var mode = spec.mode;
        var k = spec.k(rng);
        var a0 = spec.aCore(rng);
        var b0 = spec.bCore(rng);

        var refA, refB, askA, askB, right, others, asked;
        if (mode === 'single') {                  // 一个乘数不变，另一个乘 k（旧知，基础档）
          refA = a0; refB = b0; askA = a0 * k; askB = b0;
          right = SCALE_CODE.MUL_K;
          others = [[SCALE_CODE.MUL_KK, 'PATTERN_OVER'], [SCALE_CODE.SAME, 'PATTERN_BASE']];
          asked = '一个乘数乘 ' + k + '，另一个乘数不变，积会怎么变？';
        } else if (mode === 'both-up') {           // 例1 的表：从左往右
          refA = a0; refB = b0; askA = a0 * k; askB = b0 * k;
          right = SCALE_CODE.MUL_KK;
          others = [[SCALE_CODE.MUL_K, 'PATTERN_LINEAR'], [SCALE_CODE.SAME, 'PATTERN_BASE']];
          asked = '两个乘数都乘 ' + k + '，积会怎么变？';
        } else if (mode === 'both-down') {         // 同一张表：从右往左
          refA = a0 * k; refB = b0 * k; askA = a0; askB = b0;
          right = SCALE_CODE.DIV_KK;
          others = [[SCALE_CODE.DIV_K, 'PATTERN_LINEAR'], [SCALE_CODE.SAME, 'PATTERN_BASE']];
          asked = '两个乘数都除以 ' + k + '，积会怎么变？';
        } else if (mode === 'reverse') {           // 已知变化后的积，倒回去找原来的积
          refA = a0 * k; refB = b0 * k; askA = a0; askB = b0;
          right = SCALE_CODE.MUL_KK;
          others = [[SCALE_CODE.MUL_K, 'PATTERN_LINEAR'], [SCALE_CODE.SAME, 'PATTERN_BASE']];
          asked = '从原来那个积变到现在这个积，是乘了几回 ' + k + '？';
        } else {                                   // 课堂活动：一乘一除，积不变
          refA = a0; refB = b0 * k; askA = a0 * k; askB = b0;
          right = SCALE_CODE.SAME;
          others = [[SCALE_CODE.MUL_K, 'PATTERN_LINEAR'], [SCALE_CODE.DIV_K, 'PATTERN_DIV']];
          asked = '一个乘数乘 ' + k + '，另一个乘数除以 ' + k + '，积会怎么变？';
        }

        var ref = refA * refB;
        var answer = askA * askB;

        // 「积怎么变」这一步：错因落在"跟着变几回"上，和算错数分开。
        var scaleStep = {
          id: 'scale',
          tier: 1,
          type: 'choice',
          prompt: asked,
          answer: right,
          options: shuffle(rng, [{ value: right, label: scaleLabel(k, right), tag: null }].concat(
            others.map(function (o) {
              return { value: o[0], label: scaleLabel(k, o[0]), tag: o[1] };
            }))),
          hint: '一个乘数变一回，积就跟着变一回；两个都变，积要变两回。',
          teach: [asked + ' —— ' + scaleLabel(k, right)]
        };

        // 基准那道乘法（tier 2）：规律的起点。答错它，后面推得再对也没用。
        var baseStep = {
          id: 'base',
          tier: 2,
          type: 'number',
          prompt: '先算原来那道：' + refA + ' × ' + refB + ' = ?',
          answer: ref,
          distractors: dedupeDistractors(ref, [
            { value: (refA + 1) * refB, tag: 'BASE_PROD' },
            { value: refA * (refB + 1), tag: 'BASE_PROD' }
          ]),
          hint: '这一道是起点，老老实实算出来。',
          teach: [refA + ' × ' + refB + ' = ' + ref]
        };

        var wrongs = [{ value: ref, tag: 'PATTERN_BASE' }];
        if (mode === 'single') wrongs.push({ value: ref * k * k, tag: 'PATTERN_OVER' });
        if (mode === 'both-up') {
          wrongs.push({ value: ref * k, tag: 'PATTERN_LINEAR' });
          if (k * k !== k + k) wrongs.push({ value: ref * (k + k), tag: 'PATTERN_ADD' });
        }
        if (mode === 'both-down') {
          wrongs.push({ value: ref / k, tag: 'PATTERN_LINEAR' });
          wrongs.push({ value: ref * k * k, tag: 'PATTERN_DIV' });
        }
        if (mode === 'invariant') {
          wrongs.push({ value: ref * k, tag: 'PATTERN_LINEAR' });
          wrongs.push({ value: ref / k, tag: 'PATTERN_DIV' });
        }
        // 倒着做的时候，错法是"倒不回去"：只除了一回（k）、或者把 k×k 当成 k+k 来除
        if (mode === 'reverse') {
          wrongs.push({ value: ref / k, tag: 'PATTERN_LINEAR' });
          if (ref % (k + k) === 0) wrongs.push({ value: ref / (k + k), tag: 'PATTERN_ADD' });
        }

        var ruleLines = [];
        if (mode === 'single') ruleLines.push('一个乘数乘 ' + k + '，另一个不变 → 积乘 ' + k);
        if (mode === 'both-up') ruleLines.push('两个乘数都乘 ' + k + ' → 积乘 ' + k + '×' + k + ' = ' + (k * k));
        if (mode === 'both-down') ruleLines.push('两个乘数都除以 ' + k + ' → 积除以 ' + k + '，再除以 ' + k);
        if (mode === 'invariant') ruleLines.push('一个乘 ' + k + '、一个除以 ' + k + ' → 一涨一消，积不变');
        if (mode === 'reverse') ruleLines.push('现在是原来的积乘了 ' + k + '×' + k + ' 得来的 → 倒回去要连除两回');

        var finalStep = {
          id: 'final',
          tier: 0,
          type: 'number',
          prompt: askA + ' × ' + askB + ' = ?',
          answer: answer,
          distractors: dedupeDistractors(answer, wrongs),
          hint: mode === 'reverse'
            ? '倒回去想：' + ref + ' 是原来的积乘了两回 ' + k + ' 得来的，所以原来的积要连除两回。'
            : '不用重新竖式：看乘数各自变了几回，让 ' + ref + ' 跟着变。',
          teach: [refA + ' × ' + refB + ' = ' + ref].concat(ruleLines)
            .concat([askA + ' × ' + askB + ' = ' + answer])
        };

        return {
          stem: (mode === 'reverse' ? '倒着找规律：' : '找规律，不用重新竖式：') +
            refA + ' × ' + refB + ' = ' + ref + '，那么 ' + askA + ' × ' + askB + ' = ?',
          steps: [baseStep, scaleStep, finalStep],
          facts: {
            kind: 'product-rule', mode: mode, k: k,
            refA: refA, refB: refB, ref: ref, askA: askA, askB: askB,
            expect: answer
          }
        };
      }
    };
  }

  /* ==================== 第五单元 归一 / 归总（教材 P64 解决问题）==================== */
  // 教案的写法是"先求单一量"和"先求倍数"两种思路，重点在**中间那一步必须先求出来**：
  // 归一先求一份，归总先求总数。孩子最典型的错法就是跳过中间那步，
  // 直接拿题里现成的两个数相乘 —— 所以这个族里 NO_UNIT_STEP / NO_TOTAL_STEP
  // 是第一优先的探针，比"算错了"有用得多。
  function familyUnitRate(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var mode = spec.mode;

        /* ---------- 归一：已知"几份一共多少"，求"另几份多少" ---------- */
        if (mode === 'unit') {
          var given = spec.given(rng);              // 已知的份数
          var per = spec.per(rng);                  // 每份的价钱（保证整除）
          var want = pickInt(rng, given + 1, given + 4);
          var total = per * given;
          var answer = per * want;

          return {
            stem: '买 ' + given + ' 个同样的文具盒要 ' + total + ' 元，买 ' + want + ' 个要多少元？',
            steps: [
              {
                id: 'unit', tier: 1, type: 'number',
                prompt: '先求一个文具盒多少元：' + total + ' ÷ ' + given + ' = ?',
                answer: per,
                distractors: dedupeDistractors(per, [
                  { value: total * given, tag: 'DIV_MUL_REVERSE' },
                  { value: total - given, tag: 'QUANTITY_WRONG' },
                  { value: per + 1, tag: 'UNIT_RATE_CALC' }
                ]),
                hint: '平均分用除法：总钱数 ÷ 个数。',
                teach: [total + ' ÷ ' + given + ' = ' + per + '（元）—— 这是一个文具盒的价钱']
              },
              {
                id: 'relation', tier: 2, type: 'choice',
                prompt: '求出"一个多少元"之后，下一步该怎么办？',
                answer: 1,
                options: shuffle(rng, [
                  { value: 1, label: '再乘要买的个数', tag: null },
                  { value: 2, label: '加上要买的个数', tag: 'QUANTITY_WRONG' },
                  { value: 3, label: '直接用原来的总钱数就行', tag: 'COPY_GIVEN' }
                ]),
                hint: '一份的价钱有了，要几份就乘几。',
                teach: ['一份 × 份数 = 总数，所以 ' + per + ' × ' + want]
              },
              {
                id: 'final', tier: 0, type: 'number',
                prompt: '买 ' + want + ' 个要多少元？',
                answer: answer,
                distractors: dedupeDistractors(answer, [
                  { value: total * want, tag: 'NO_UNIT_STEP' },
                  { value: total, tag: 'COPY_GIVEN' },
                  { value: (per + 1) * want, tag: 'UNIT_RATE_CALC' }
                ]),
                hint: '先算出一个多少元，再乘 ' + want + '。',
                teach: [total + ' ÷ ' + given + ' = ' + per + '（元）', per + ' × ' + want + ' = ' + answer + '（元）']
              }
            ],
            facts: {
              kind: 'unit-rate', mode: 'unit', per: per, given: given,
              total: total, want: want, expect: answer
            }
          };
        }

        /* ---------- 归总：总数不变，每份数变了，份数跟着变 ---------- */
        if (mode === 'total') {
          // 构造上就保证能整除：每间 q×dA 块、铺 rooms 间，总数 = q×dA×rooms；
          // 新的每间块数取 q×dC（dC 是 dA×rooms 的约数、且比 dA 小），
          // 于是"可以铺几间" = dA×rooms ÷ dC 必是整数，不用事后挑题。
          var q = spec.q(rng);
          var dA = pickInt(rng, 2, 4);
          var rooms = spec.rooms(rng);
          var each = q * dA;
          var sum = each * rooms;
          var base = dA * rooms;
          var cands = [];
          for (var d = 1; d < dA; d++) {
            if (base % d === 0) cands.push(d);
          }
          var dC = cands[Math.floor(rng() * cands.length)];
          var news = q * dC;
          var answerT = sum / news;

          return {
            stem: '一间教室铺 ' + each + ' 块地砖，' + rooms + ' 间一共要多少块？如果一间只铺 ' +
              news + ' 块，这些砖可以铺几间？',
            steps: [
              {
                id: 'total', tier: 1, type: 'number',
                prompt: '先求一共有多少块砖：' + each + ' × ' + rooms + ' = ?',
                answer: sum,
                distractors: dedupeDistractors(sum, [
                  { value: each + rooms, tag: 'QUANTITY_WRONG' },
                  { value: sum + each, tag: 'CORE_CALC' }
                ]),
                hint: '每间铺的块数 × 间数 = 一共的块数。',
                teach: [each + ' × ' + rooms + ' = ' + sum + '（块）']
              },
              {
                id: 'relation', tier: 2, type: 'choice',
                prompt: '砖的总数变了没有？',
                answer: 1,
                options: shuffle(rng, [
                  { value: 1, label: '没变，还是这些砖，只是每间铺得少了', tag: null },
                  { value: 2, label: '变了，每间铺几块就要重新算总数', tag: 'NO_TOTAL_STEP' },
                  { value: 3, label: '变了，间数一变总数就变', tag: 'NO_TOTAL_STEP' }
                ]),
                hint: '归总的题，先抓那个不变的总量。',
                teach: ['砖还是那 ' + sum + ' 块 —— 总数不变，所以能铺的间数 = ' + sum + ' ÷ ' + news]
              },
              {
                id: 'final', tier: 0, type: 'number',
                prompt: '这些砖可以铺几间？',
                answer: answerT,
                distractors: dedupeDistractors(answerT, [
                  { value: rooms * news, tag: 'NO_TOTAL_STEP' },
                  { value: sum * news, tag: 'DIV_MUL_REVERSE' },
                  { value: sum - news, tag: 'QUANTITY_WRONG' },
                  { value: rooms, tag: 'COPY_GIVEN' }
                ]),
                hint: '拿一共的块数除以每间新的块数。',
                teach: [each + ' × ' + rooms + ' = ' + sum + '（块）', sum + ' ÷ ' + news + ' = ' + answerT + '（间）']
              }
            ],
            facts: {
              kind: 'unit-rate', mode: 'total', each: each, rooms: rooms,
              total: sum, alt: news, expect: answerT
            }
          };
        }

        /* ---------- 归一 + 付钱找零（两步半，挑战档）---------- */
        var g2 = spec.given(rng);
        var p2 = spec.per(rng);
        var t2 = p2 * g2;
        var w2 = pickInt(rng, g2 + 1, g2 + 3);
        var cost = p2 * w2;
        var pay = spec.pay(cost, p2);
        var answerC = pay - cost;

        return {
          stem: '买 ' + g2 + ' 个同样的书包要 ' + t2 + ' 元。王老师买 ' + w2 + ' 个，' +
            '付了 ' + pay + ' 元，应找回多少元？',
          steps: [
            {
              id: 'unit', tier: 1, type: 'number',
              prompt: '先求一个书包多少元：' + t2 + ' ÷ ' + g2 + ' = ?',
              answer: p2,
              distractors: dedupeDistractors(p2, [
                { value: t2 * g2, tag: 'DIV_MUL_REVERSE' },
                { value: p2 + 1, tag: 'UNIT_RATE_CALC' }
              ]),
              hint: '平均分用除法。',
              teach: [t2 + ' ÷ ' + g2 + ' = ' + p2 + '（元）']
            },
            {
              id: 'cost', tier: 1, type: 'number',
              prompt: '再求 ' + w2 + ' 个书包多少元：' + p2 + ' × ' + w2 + ' = ?',
              answer: cost,
              distractors: dedupeDistractors(cost, [
                { value: t2, tag: 'COPY_GIVEN' },
                { value: cost + p2, tag: 'CORE_CALC' }
              ]),
              hint: '一个的价钱 × 个数。',
              teach: [p2 + ' × ' + w2 + ' = ' + cost + '（元）—— 这是要付的钱']
            },
            {
              id: 'final', tier: 0, type: 'number',
              prompt: '应找回多少元？',
              answer: answerC,
              distractors: dedupeDistractors(answerC, [
                { value: cost, tag: 'CHANGE_WRONG' },
                { value: pay - t2, tag: 'NO_UNIT_STEP' },
                { value: pay, tag: 'COPY_GIVEN' }
              ]),
              hint: '找回的钱 = 付的钱 − 要付的钱，别停在乘积那一步。',
              teach: [p2 + ' × ' + w2 + ' = ' + cost + '（元）', pay + ' − ' + cost + ' = ' + answerC + '（元）']
            }
          ],
          facts: {
            kind: 'unit-rate', mode: 'change', per: p2, given: g2,
            total: t2, want: w2, cost: cost, pay: pay, expect: answerC
          }
        };
      }
    };
  }

  /* ==================== 第一单元 近似数反推最大 / 最小（挑战档）==================== */
  // 同步试卷里那类 ★ 题："一个数省略万位后面的尾数后约是 35 万，这个数最大是多少？"
  // 教案《近似数》一课的难点就在这里 —— 正向四舍五入大家都会，倒过来就要想清楚：
  //   最大 → 舍去得到的，尾数尽可能大但不能进位（千位只能到 4）
  //   最小 → 往前一个万借，靠进 1 才得到 35 万（千位最小是 5）
  // 这两条路完全不同，所以求最大 / 求最小各做一个模板，错因也分开探测。
  function familyRoundExtreme(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var W = spec.wMin + Math.floor(rng() * (spec.wMax - spec.wMin + 1));
        var UP = 10000, LOOK = 1000;
        var askMax = spec.ask === 'max';
        var answer = askMax ? W * UP + 4999 : (W - 1) * UP + 5000;
        var other = askMax ? (W - 1) * UP + 5000 : W * UP + 4999;

        var digitStep = {
          id: 'digit',
          tier: 1,
          type: 'choice',
          prompt: askMax
            ? '要这个数尽可能大，千位上最大能填几？'
            : '要这个数尽可能小，千位上最小能填几？',
          answer: askMax ? 4 : 5,
          options: shuffle(rng, (askMax
            ? [[4, null], [9, 'BOUND_OVER'], [3, 'BOUND_UNDER']]
            : [[5, null], [4, 'BOUND_UNDER'], [0, 'MAXMIN_SIDE']])
            .map(function (o) {
              return { value: o[0], label: '填 ' + o[0], tag: o[1] };
            })),
          hint: askMax
            ? '再大一点就要往前进位了，近似数就不再是题目给的那个万数。'
            : '求最小的数要往前一个万借 —— 这一位得填到刚好能往前进 1。',
          teach: askMax
            ? ['求最大：千位填 ' + 4 + '（再大就要进位），后面每一位都填最大的数',
              '所以最大是 ' + answer]
            : ['求最小：要往前一个万借，靠千位进 1 才凑成 ' + W + ' 万',
              '所以千位最小填 5，后面每一位都填 0，最小是 ' + answer]
        };

        var finalStep = {
          id: 'final',
          tier: 0,
          type: 'number',
          prompt: '这个数' + (askMax ? '最大' : '最小') + '是多少？（写完整的数，不要带"万"）',
          answer: answer,
          distractors: dedupeDistractors(answer, [
            { value: other, tag: 'MAXMIN_SIDE' },
            { value: W * UP, tag: 'COPY_APPROX' },
            askMax
              ? { value: W * UP + 5000, tag: 'BOUND_OVER' }
              : { value: (W - 1) * UP + 4999, tag: 'BOUND_UNDER' }
          ]),
          hint: '先定千位能填几，再把后面四位填到最大（或最小）。',
          teach: digitStep.teach.concat([
            W + ' 万写作 ' + (W * UP) + '，它只是其中一个可能的数，不是答案'
          ])
        };

        return {
          stem: '一个数省略万位后面的尾数后约是 ' + W + ' 万，这个数' +
            (askMax ? '最大' : '最小') + '是多少？',
          steps: [digitStep, finalStep],
          facts: {
            kind: 'round-extreme', ask: spec.ask, w: W,
            approx: W * UP, expect: answer
          }
        };
      }
    };
  }

  // 族 F-2：改写 vs 求近似数 —— 符号辨析（380000 = 38 万 ／ 428000 ≈ 43 万）
  //
  // 教案的教后反思点名的就是这一条："混淆改写（=）与求近似数（≈）"。
  // 两道题孩子都会算，符号却乱用 —— 因为他不确定"约等于"到底算不算一个数。
  // 原来的模板里改写归改写、近似归近似，各练各的，**没有一道题把两个放在一起比过**，
  // 所以这个错因一直没地方被探测到。这一族就是补那个探测点的。
  //
  // 设计上有两处是刻意的，改之前请先读：
  //   1. 不进位（尾数舍掉）的近似数会算出和改写**一样的万数**（384900 ≈ 38 万），
  //      选项文本就分不出对错了。所以关键位固定取 5~9，让近似值必然往前进 1。
  //   2. 「380000 ≈ 38 万」这种写法，严格说起来数值并没错，孩子可能来抬杠。
  //      所以两个错误选项里都另外埋了一处**数值上就站不住**的半句
  //      （把 428000 写成 = 43 万），保证这题只有一种读法、只有一个能选的答案。
  function familyEqApprox(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var w1 = pickInt(rng, 11, 98);
        var A = w1 * 10000;                        // 整万数：改写得干净，两边相等
        var w2 = pickInt(rng, 11, 98);
        var d = pickInt(rng, 5, 9);                // 必然往前进 1（见上面第 1 条）
        var rest = pickInt(rng, 1, 999);
        var B = w2 * 10000 + d * 1000 + rest;      // 尾数省掉之后就不是原数了
        var Bn = w2 + 1;

        var SENT_OK = 1, SENT_SWAP = 2, SENT_ALL_EQ = 3;
        var sentences = {};
        sentences[SENT_OK] = A + ' = ' + w1 + ' 万，' + B + ' ≈ ' + Bn + ' 万';
        sentences[SENT_SWAP] = A + ' ≈ ' + w1 + ' 万，' + B + ' = ' + Bn + ' 万';
        sentences[SENT_ALL_EQ] = A + ' = ' + w1 + ' 万，' + B + ' = ' + Bn + ' 万';

        return {
          stem: A + ' 改写成用「万」作单位的数，' + B + ' 省略万位后面的尾数求近似数。' +
            '下面哪一句话把两个符号都用对了？',
          steps: [
            {
              id: 'near',
              tier: 1,
              type: 'number',
              prompt: B + ' 省略万位后面的尾数，约是多少万？',
              answer: Bn,
              distractors: dedupeDistractors(Bn, [
                { value: w2, tag: 'ROUND_DIR' },
                { value: B, tag: 'NOT_IN_UNIT' }
              ]),
              hint: '看千位上是 ' + d + '，' + (d >= 5 ? '5 及以上要往前进 1。' : '比 5 小要舍去。'),
              teach: ['千位上是 ' + d + '，往前进 1，所以 ' + B + ' ≈ ' + Bn + ' 万']
            },
            {
              id: 'rw',
              tier: 2,
              type: 'number',
              prompt: A + ' 改写成用「万」作单位的数，是多少万？',
              answer: w1,
              distractors: dedupeDistractors(w1, [
                { value: w1 * 10, tag: 'UNIT_ZERO_FEW' },
                { value: A, tag: 'NOT_REWRITTEN' }
              ]),
              hint: '1 万 = 10000，去掉末尾的 4 个 0。',
              teach: [A + ' 去掉末尾 4 个 0 是 ' + w1 + '，写成 ' + w1 + ' 万']
            },
            {
              id: 'final',
              tier: 0,
              type: 'choice',
              prompt: '哪一句话两个符号都用对了？',
              answer: SENT_OK,
              options: shuffle(rng, [
                { value: SENT_OK, tag: null },
                // 两个符号都用反：改写不敢写等号，近似数反倒写了等号
                { value: SENT_SWAP, tag: 'REWRITE_VS_APPROX' },
                // 只知道"省略尾数"，不知道省完就不等了
                { value: SENT_ALL_EQ, tag: 'REAL_EQ_MIX' }
              ]).map(function (o) {
                return { value: o.value, label: sentences[o.value], tag: o.tag };
              }),
              hint: '两个数各自比一比：改完之后还是不是原来那个数。还是同一个数才写 "="。',
              teach: [
                '① ' + A + ' 末尾正好有 4 个 0，去掉之后 ' + w1 + ' 万 = ' + A + '，两边是同一个数，写 "="',
                '② ' + B + ' 的尾数被省掉了，' + Bn + ' 万 = ' + (Bn * 10000) + '，跟 ' + B + ' 并不是同一个数，只能写 "≈"',
                '③ 所以 ' + sentences[SENT_OK]
              ]
            }
          ],
          facts: {
            kind: 'eq-approx', a: A, b: B, w1: w1, w2: w2, lookDigit: d,
            approx: Bn, expect: SENT_OK
          }
        };
      }
    };
  }

  /* ==================== 拓展档：教材里标了 ★ 的那几道 ====================
   *
   * 这三族是"孩子说太简单"之后补的。它们和上面所有题的区别只有一条：
   * **题面里少了一步现成的条件**，得自己先把它理出来 ——
   *   · 两种票价：老师和学生不是一个价，要分两摊（教材 P53 第 12 题）
   *   · 往返还时间：去和回是同一段路，这个"不变"题里没说（教材 P65 的表格）
   *   · 组成乘积最大的算式：算式本身得自己排（教材 P53 的思考题）
   *
   * 每一族的原型都是本册教材上真有的那一道，不是凭空加码。
   * 判分一样靠程序算，干扰项一样是错因探针。
   */

  // 两种票价（教材 P53 第 12 题："3 名老师和 105 名学生，淡季 60 元/人，学生票半价"）
  //
  // 难点不在乘法，在"这两摊不是同一个价"。所以干扰项里一定有"两摊都按全价"
  // （孩子最常见的省事做法）和"只算了其中一摊"—— 它们对应两件不同的事：
  // 前者是没看清价钱，后者是漏了条件，要讲的话也是两句。
  function familyTicketTwoPrice(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        // 票价取偶数：半价才是个整数（四年级还没学小数）
        var price = spec.price(rng) * 2;
        var half = price / 2;
        var teachers = spec.teachers(rng);
        var students = spec.students(rng);
        var teacherCost = teachers * price;
        var studentCost = students * half;
        var total = teacherCost + studentCost;

        return {
          stem: '门票 ' + price + ' 元/人，学生票半价。' + teachers + ' 名老师和 ' +
            students + ' 名学生都买门票，一共要多少元？',
          steps: [
            {
              id: 'half', tier: 1, type: 'number',
              prompt: '学生票每张多少元？',
              answer: half,
              distractors: dedupeDistractors(half, [
                { value: price, tag: 'HALF_WRONG' },      // 忘了半价
                { value: price * 2, tag: 'HALF_WRONG' }   // 把"半价"写成了两倍
              ]),
              hint: '半价就是原价的一半，用原价除以 2。',
              teach: [price + ' ÷ 2 = ' + half + '（元）—— 这是一张学生票的价钱']
            },
            {
              id: 'teacher', tier: 2, type: 'number',
              prompt: '老师（按全价）一共要多少元？',
              answer: teacherCost,
              distractors: dedupeDistractors(teacherCost, [
                { value: students * price, tag: 'CLASS_MIX' },  // 拿学生的人数算了全价
                { value: teachers * half, tag: 'HALF_WRONG' }   // 老师也按半价算了
              ]),
              hint: '老师按全价：' + teachers + ' × ' + price + '。',
              teach: [teachers + ' × ' + price + ' = ' + teacherCost + '（元）']
            },
            {
              id: 'final', tier: 0, type: 'number',
              prompt: '两摊加起来，一共要多少元？',
              answer: total,
              distractors: dedupeDistractors(total, [
                { value: (teachers + students) * price, tag: 'HALF_WRONG' },  // 都按全价
                { value: (teachers + students) * half, tag: 'HALF_WRONG' },   // 都按半价
                { value: teacherCost, tag: 'CLASS_MISS' },                    // 只算了老师
                { value: studentCost, tag: 'CLASS_MISS' }                     // 只算了学生
              ]),
              hint: '老师那摊 + 学生那摊。学生那摊是 ' + students + ' × ' + half + '。',
              teach: [
                teachers + ' × ' + price + ' = ' + teacherCost + '（元）',
                students + ' × ' + half + ' = ' + studentCost + '（元）',
                teacherCost + ' + ' + studentCost + ' = ' + total + '（元）'
              ]
            }
          ],
          facts: {
            kind: 'ticket-two', price: price, half: half,
            teachers: teachers, students: students,
            teacherCost: teacherCost, studentCost: studentCost, expect: total
          }
        };
      }
    };
  }

  // 往返（教材 P65 的表格：速度、时间、路程知二求一；P53 第 5 题是同一段关系）
  //
  // 关键不在公式，在看出"去和回是同一段路"—— 这句话题里没写。
  // 所以第一个辅助步问的就是这段路；而"抄去时的时间"单独占一个探针
  // （COPY_GIVEN）：那不是算错，是压根没意识到速度变了，讲法也不一样。
  function familyRoundTrip(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var v1 = spec.speed(rng);
        var t1 = spec.hours(rng);
        var s = v1 * t1;
        // 回来的速度取这段路的约数：回来的时间才是整数（四年级不学分数的小时）
        var cands = [];
        for (var d = spec.vMin; d <= spec.vMax; d++) {
          if (d !== v1 && s % d === 0 && s / d !== t1) cands.push(d);
        }
        if (!cands.length) cands.push(v1);
        var v2 = cands[pickInt(rng, 0, cands.length - 1)];
        var t2 = s / v2;

        return {
          stem: '一辆车去时每小时行 ' + v1 + ' 千米，行了 ' + t1 + ' 小时。' +
            '原路返回时每小时行 ' + v2 + ' 千米，返回要多少小时？',
          steps: [
            {
              id: 'dist', tier: 1, type: 'number',
              prompt: '去时走的这段路是多少千米？',
              answer: s,
              distractors: dedupeDistractors(s, [
                { value: v1 + t1, tag: 'QUANTITY_WRONG' },
                { value: v2 * t1, tag: 'QUANTITY_WRONG' }   // 拿回来的速度配去时的时间
              ]),
              hint: '速度 × 时间 = 路程。去和回是同一段路，这个数两边都要用。',
              teach: [v1 + ' × ' + t1 + ' = ' + s + '（千米）—— 这也是回来要走的那段路']
            },
            {
              id: 'relation', tier: 2, type: 'choice',
              prompt: '求"返回要多少小时"，用哪个关系式？',
              answer: 3,
              options: shuffle(rng, [
                { value: 1, label: '速度 × 时间 = 路程', tag: 'RELATION_REVERSE' },
                { value: 2, label: '路程 ÷ 时间 = 速度', tag: 'RELATION_REVERSE' },
                { value: 3, label: '路程 ÷ 速度 = 时间', tag: null }
              ]),
              hint: '要求的是时间，就用路程 ÷ 速度。注意用的是**返回时**的速度。',
              teach: ['路程 ÷ 速度 = 时间']
            },
            {
              id: 'final', tier: 0, type: 'number',
              prompt: '返回要多少小时？',
              answer: t2,
              distractors: dedupeDistractors(t2, [
                { value: t1, tag: 'COPY_GIVEN' },            // 速度变了还抄去时的时间
                { value: s * v2, tag: 'DIV_MUL_REVERSE' },   // 该除的做成乘法
                { value: s - v2, tag: 'QUANTITY_WRONG' }
              ]),
              hint: '路程是 ' + s + ' 千米，返回的速度是 ' + v2 + '，用除法。',
              teach: [
                '去和回是同一段路：' + s + ' 千米',
                v2 + ' 千米/时，' + s + ' ÷ ' + v2 + ' = ' + t2 + '（小时）'
              ]
            }
          ],
          facts: { kind: 'round-trip', v1: v1, t1: t1, v2: v2, s: s, expect: t2 }
        };
      }
    };
  }

  // 组成乘积最大的算式（教材 P53 的思考题，原题是"用 0、1、2、3、4 五个数字"）
  //
  // 为什么它能做成本系统的题：答案不是"感觉"，是**枚举出来的** ——
  // 五个数字排成"三位数 × 两位数"一共就几十种，程序把它们全乘一遍取最大，
  // 孩子要做的正是同一件事（方法「大数占高位，两数要挨着」只是让这一步少算几种）。
  // 所以 facts.expect 一定是那个最大值，测试照着枚举验一遍即可。
  //
  // 三个错选项各有教法：挑了最小的（MAXMIN_REVERSE）、把大数字全堆进三位数
  // （UNBALANCED —— 一个数特别大、另一个特别小，乘积反而小）、随便排的（PLACE_LOW）。
  function familyBiggestProduct(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        // 五个不同的数字，必须有 0（原题就有 0：0 放哪一位，正是这道题真正的坎）
        var digits = spec.digits(rng);

        var perms = [];
        (function walk(used, cur) {
          if (cur.length === digits.length) { perms.push(cur.slice()); return; }
          for (var i = 0; i < digits.length; i++) {
            if (used[i]) continue;
            used[i] = true;
            cur.push(digits[i]);
            walk(used, cur);
            cur.pop();
            used[i] = false;
          }
        })(digits.map(function () { return false; }), []);

        function three(arr) { return arr[0] * 100 + arr[1] * 10 + arr[2]; }
        var all = [];
        perms.forEach(function (p) {
          // 前三位做三位数、后两位做两位数；两个数的首位都不能是 0
          if (p[0] === 0 || p[3] === 0) return;
          var a = three(p), b = p[3] * 10 + p[4];
          all.push({ a: a, b: b, prod: a * b });
        });
        all.sort(function (x, y) { return y.prod - x.prod; });

        var best = all[0];
        var worst = all[all.length - 1];
        // "大数字全堆进三位数"：从大到小排，前三个给三位数、后两个给两位数 ——
        // 这是孩子最直觉的做法，而它往往不是乘积最大的那个
        var desc = digits.slice().sort(function (x, y) { return y - x; });
        var greedy = { a: three(desc.slice(0, 3)), b: desc[3] * 10 + desc[4] };
        greedy.prod = greedy.a * greedy.b;
        if (greedy.a === best.a && greedy.b === best.b) {
          greedy = all[Math.min(1, all.length - 1)];   // 这次贪心凑巧就是最优，换一个
        }
        var mid = all[Math.floor(all.length / 2)];

        var opts = [];
        function push(o, tag) {
          if (opts.some(function (x) { return x.a === o.a && x.b === o.b; })) return;
          opts.push({ a: o.a, b: o.b, tag: tag });
        }
        push(best, null);
        push(worst, 'MAXMIN_REVERSE');
        push(greedy, 'UNBALANCED');
        push(mid, 'PLACE_LOW');
        while (opts.length < 3 && opts.length < all.length) push(all[opts.length], 'PLACE_LOW');

        var idx = shuffle(rng, opts.map(function (o, i) { return i; }));
        var answerValue = -1;
        idx.forEach(function (i, pos) { if (!opts[i].tag) answerValue = pos + 1; });

        return {
          stem: '用 ' + digits.join('、') + ' 这五个数字组成一个三位数乘两位数的算式' +
            '（每个数字只能用一次），乘积最大的是下面哪一个？',
          steps: [
            {
              id: 'place', tier: 1, type: 'choice',
              prompt: '要使乘积最大，这五个数字里最大的那个应该放在哪一位？',
              answer: 1,
              options: shuffle(rng, [
                { value: 1, label: '三位数的百位', tag: null },
                { value: 2, label: '两位数的十位', tag: 'UNBALANCED' },
                { value: 3, label: '三位数的个位', tag: 'PLACE_LOW' }
              ]),
              hint: '百位比十位"值钱"：同一个数字放在百位，比放在十位多出十倍。',
              teach: ['数字越大越要往高的数位放 —— 百位最值钱，个位最不值钱。']
            },
            {
              id: 'balance', tier: 2, type: 'choice',
              prompt: '两个算式用的数字一样，哪一类乘积会更大？',
              answer: 1,
              options: shuffle(rng, [
                { value: 1, label: '两个数挨得近的（都不太小）', tag: null },
                { value: 2, label: '三位数尽量大、两位数尽量小', tag: 'UNBALANCED' }
              ]),
              hint: '一个特别大、一个特别小，乘出来反而小 —— 两个数要挨得近。',
              teach: ['同样的数字，两个数挨得近的那个乘积更大：不要只顾着把三位数堆大。']
            },
            {
              id: 'final', tier: 0, type: 'choice',
              prompt: '选乘积最大的那个算式：',
              answer: answerValue,
              options: idx.map(function (i, pos) {
                return {
                  value: pos + 1,
                  label: opts[i].a + ' × ' + opts[i].b,
                  tag: opts[i].tag
                };
              }),
              hint: '不放心就把几个候选都乘一遍比一比 —— 这道题的答案本来就是比出来的。',
              teach: [
                '最大的数字放百位，两个数还要挨得近',
                best.a + ' × ' + best.b + ' = ' + best.prod + '，这里面它是最大的'
              ]
            }
          ],
          facts: {
            kind: 'biggest-product', digits: digits.slice(),
            bestA: best.a, bestB: best.b, worstA: worst.a, worstB: worst.b,
            expect: best.prod
          }
        };
      }
    };
  }

  // 近似数与原数最多相差多少（教材 P17 求近似数的再往下走一层）
  //
  // "省略万位后面的尾数"之后，原数和近似数最多差多少？答案就是半个万 —— 5000。
  // 难在**两边都要想到**：往上最多到 354999（差 4999），往下最多到 345000（差正好 5000）。
  // 只想一边就会答 4999，所以 GAP_ONE_SIDE 是这道题最主要的探针。
  function familyApproxGap(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var unitName = spec.unitName;
        var unitPow = spec.unitPow;
        var w = spec.w(rng);                  // 近似数是多少万（亿）
        var half = unitPow / 2;               // 半个单位 —— 就是"最多相差多少"
        var exact = w * unitPow;
        var maxNum = exact + half - 1;        // 往上最多到这儿
        var minNum = exact - half;            // 往下最多到这儿

        return {
          stem: '一个数省略' + spec.tailName + '后面的尾数后约是 ' + w + ' ' + unitName +
            '，这个数与 ' + w + ' ' + unitName + '最多相差多少？',
          steps: [
            {
              id: 'max', tier: 1, type: 'number',
              prompt: '这个数最大是多少？（还约等于 ' + w + ' ' + unitName + '）',
              answer: maxNum,
              distractors: dedupeDistractors(maxNum, [
                { value: exact + half, tag: 'BOUND_OVER' },           // 再大 1 就要进上去了
                { value: exact + half * 10 - 1, tag: 'WRONG_DIGIT' }  // 数位看错了一级
              ]),
              hint: '要"舍"掉才得到 ' + w + ' ' + unitName + '：那一位最大能填几？后面几位都填 9。',
              teach: ['最大是 ' + maxNum + '：再大 1 就要进上去，近似数就不是 ' + w + ' ' + unitName + ' 了']
            },
            {
              id: 'min', tier: 2, type: 'number',
              prompt: '这个数最小是多少？',
              answer: minNum,
              distractors: dedupeDistractors(minNum, [
                { value: minNum - 1, tag: 'BOUND_UNDER' },        // 再小 1 就舍回上一个单位了
                { value: exact - half / 10, tag: 'WRONG_DIGIT' }  // 数位看错了一级
              ]),
              hint: '要"进"上来才得到 ' + w + ' ' + unitName + '：那一位最小能填几？',
              teach: ['最小是 ' + minNum + '：再小 1 就只能舍成 ' + (w - 1) + ' ' + unitName + ' 了']
            },
            {
              id: 'final', tier: 0, type: 'number',
              prompt: '这个数与 ' + w + ' ' + unitName + '最多相差多少？',
              answer: half,
              distractors: dedupeDistractors(half, [
                { value: half - 1, tag: 'GAP_ONE_SIDE' },   // 只想到了往大那一头
                { value: half * 10, tag: 'WRONG_DIGIT' },   // 数位错了一级
                { value: exact, tag: 'COPY_APPROX' }        // 把近似数本身抄上来了
              ]),
              hint: '往上（' + maxNum + '）差 ' + (half - 1) + '，往下（' + minNum + '）差 ' +
                half + ' —— 两边都要看，取大的那个。',
              teach: [
                '往下最多差：' + exact + ' − ' + minNum + ' = ' + half,
                '往上最多差：' + maxNum + ' − ' + exact + ' = ' + (half - 1),
                '两边比一比，最多相差 ' + half
              ]
            }
          ],
          facts: {
            kind: 'approx-gap', unitName: unitName, unitPow: unitPow, w: w,
            maxNum: maxNum, minNum: minNum, expect: half
          }
        };
      }
    };
  }

  // 一个整角分成三块（教材 P34 角的计算：课本上是分成两块，这里多一块）
  //
  // 多一块不是加计算量，是**中间那一步得自己造出来**：
  // 课本那道是"整角 − 已知的一块"，这里是"先把已知的两块合起来，再一起减"。
  // 所以第一根探针是 ADD_NOT_SUB（三块直接加起来），它是这一类最典型的错法。
  function familyAngleSplitThree(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var whole = spec.whole;                 // 180（平角）/ 360（周角）
        var a = spec.a(rng), b = spec.b(rng);
        // 第三块要留够（太小就没有"算"的必要）；重取几次仍不合适就收着用
        for (var i = 0; i < 50 && a + b > whole - 20; i++) {
          a = spec.a(rng);
          b = spec.b(rng);
        }
        var sumAB = a + b;
        var c = whole - sumAB;
        var wholeName = whole === 180 ? '平角' : '周角';

        return {
          stem: '一个' + wholeName + '被分成三个角，其中两个分别是 ' + a + '° 和 ' +
            b + '°，第三个角是多少度？',
          steps: [
            {
              // 先认整角：这一步放最前面，和课本那道"整角分成两块"是同一个开头
              id: 'whole', tier: 2, type: 'choice',
              prompt: '这个整角一共是多少度？',
              answer: whole,
              options: shuffle(rng, [
                { value: 180, label: '180°（平角）', tag: whole === 180 ? null : 'WHOLE_ANGLE_WRONG' },
                { value: 360, label: '360°（周角）', tag: whole === 360 ? null : 'WHOLE_ANGLE_WRONG' },
                { value: 90, label: '90°（直角）', tag: 'WHOLE_ANGLE_WRONG' }
              ]),
              // 提示里不许出现度数 —— 那等于把答案念出来，孩子不用想了
              hint: '先看清楚题目说的是平角还是周角：转半周是平角，转一整圈才是周角。',
              teach: [wholeName + '是 ' + whole + '°']
            },
            {
              id: 'sum', tier: 1, type: 'number',
              prompt: '已知的两块一共多少度？',
              answer: sumAB,
              distractors: dedupeDistractors(sumAB, [
                { value: a + b + 10, tag: 'PART_SUM' },
                { value: Math.abs(a - b), tag: 'PART_SUM' }
              ]),
              hint: '先把已知的这两块加起来 —— 减的时候是一起减，不是一块一块减。',
              teach: [a + '° + ' + b + '° = ' + sumAB + '°']
            },
            {
              id: 'final', tier: 0, type: 'number',
              prompt: '第三个角是多少度？',
              answer: c,
              distractors: dedupeDistractors(c, [
                { value: whole + sumAB, tag: 'ADD_NOT_SUB' },                             // 三块直接加起来
                { value: sumAB, tag: 'ADD_NOT_SUB' },                                     // 停在"两块之和"
                { value: (whole === 180 ? 360 : 180) - sumAB, tag: 'WHOLE_ANGLE_WRONG' }, // 整角认错了
                { value: c + 10, tag: 'SUB_CALC' }
              ]),
              hint: '用整角 ' + whole + '° 减去刚才加出来的 ' + sumAB + '°。',
              teach: [a + '° + ' + b + '° = ' + sumAB + '°', whole + '° − ' + sumAB + '° = ' + c + '°']
            }
          ],
          facts: {
            // x / y 沿用课本那道"整角分成两块"的字段名（x 是已知的那块），
            // 这样"题干必须带已知角的度数"那条测试也管得住这一道
            kind: 'angle-split', whole: whole, x: a, y: b, a: a, b: b,
            sumAB: sumAB, expect: c
          }
        };
      }
    };
  }

  /* ==================== 题型偏少的三个知识点，各补一道 ====================
   *
   * 家长说"题目类型也比较单一"。查了一遍每个知识点的模板数，最少的是
   * 06-02 正方形面积（2 个）、04-03 中间有 0（3 个）、05-03 归一归总（3 个）、
   * 06-01 长方形面积（3 个）。题量提到 15/20 之后，按单元练时会明显撞题型 ——
   * 同一个考法在一场里出现两三遍，孩子当然觉得"就这几种"。
   *
   * 这里补的三道都是**把两个知识点接起来**的两步题（周长→面积、面积→总产量、
   * 两次归一），答案照旧由程序算，干扰项照旧是错因探针。
   */

  // 正方形：已知周长求面积（教材 P71 面积 + P69 周长，两步接起来）
  //
  // 这道题的坎只有一个：**周长 ÷ 4 才是边长**。孩子最容易把长方形那套搬过来
  // 除以 2，或者干脆拿周长当边长 —— 所以第一根探针是 SIDE_SQUARE_CONFUSE。
  function familySquareFromPerimeter(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var s = spec.side(rng);
        var P = 4 * s;
        var area = s * s;

        return {
          stem: '一个正方形的周长是 ' + P + ' 厘米，它的面积是多少平方厘米？',
          steps: [
            {
              id: 'side', tier: 1, type: 'number',
              prompt: '这个正方形的边长是多少厘米？',
              answer: s,
              distractors: dedupeDistractors(s, [
                { value: P / 2, tag: 'SIDE_SQUARE_CONFUSE' },   // 拿长方形那套除以 2
                { value: P, tag: 'COPY_GIVEN' }                 // 周长直接当边长
              ]),
              hint: '正方形的四条边一样长，周长就是四条边加起来。',
              teach: ['周长 ÷ 4 = 边长：' + P + ' ÷ 4 = ' + s + '（厘米）']
            },
            {
              id: 'formula', tier: 2, type: 'choice',
              prompt: '求面积用哪个式子？',
              answer: 1,
              options: shuffle(rng, [
                { value: 1, label: '边长 × 边长', tag: null },
                { value: 2, label: '边长 × 4', tag: 'AREA_PERIMETER' },
                { value: 3, label: '周长 × 周长', tag: 'AREA_PERIMETER' }
              ]),
              hint: '边长 × 4 得到的是周长，不是面积。',
              teach: ['正方形的面积 = 边长 × 边长']
            },
            {
              id: 'final', tier: 0, type: 'number',
              prompt: '面积是多少平方厘米？',
              answer: area,
              distractors: dedupeDistractors(area, [
                { value: P * P, tag: 'AREA_PERIMETER' },   // 拿周长当边长
                { value: s * 4, tag: 'AREA_PERIMETER' },   // 算成了周长
                { value: P, tag: 'COPY_GIVEN' }
              ]),
              hint: '边长算出来是 ' + s + ' 厘米，面积就是边长乘边长。',
              teach: [s + ' × ' + s + ' = ' + area + '（平方厘米）']
            }
          ],
          facts: { kind: 'square-from-perimeter', P: P, s: s, expect: area }
        };
      }
    };
  }

  // 长方形：先求面积，再乘"每平方米产多少"（教材 P69 面积的应用）
  //
  // 两步里哪一步都可能错，而且错法不同：把周长当面积算（AREA_PERIMETER）、
  // 算完面积忘了乘每平方米的产量（COPY_GIVEN）。所以两个探针都要在。
  function familyAreaRate(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var L = spec.long(rng), W = spec.wide(rng), rate = spec.rate(rng);
        var area = L * W;
        var per = 2 * (L + W);
        var total = area * rate;

        return {
          stem: '一块长方形菜地长 ' + L + ' 米、宽 ' + W + ' 米。每平方米收白菜 ' +
            rate + ' 千克，这块地一共收白菜多少千克？',
          steps: [
            {
              id: 'area', tier: 1, type: 'number',
              prompt: '这块菜地的面积是多少平方米？',
              answer: area,
              distractors: dedupeDistractors(area, [
                { value: per, tag: 'AREA_PERIMETER' },
                { value: L + W, tag: 'QUANTITY_WRONG' }
              ]),
              hint: '长 × 宽才是面积；' + L + ' + ' + W + ' 再乘 2 那是周长。',
              teach: [L + ' × ' + W + ' = ' + area + '（平方米）']
            },
            {
              id: 'what', tier: 2, type: 'choice',
              prompt: '要求"一共收多少千克"，得先求什么？',
              answer: 1,
              options: shuffle(rng, [
                { value: 1, label: '菜地的面积', tag: null },
                { value: 2, label: '菜地的周长', tag: 'AREA_PERIMETER' }
              ]),
              hint: '"每平方米产多少"是按面积算的，不是按一圈的长度。',
              teach: ['每平方米的产量要乘面积：面积 × 每平方米的产量']
            },
            {
              id: 'final', tier: 0, type: 'number',
              prompt: '一共收白菜多少千克？',
              answer: total,
              distractors: dedupeDistractors(total, [
                { value: per * rate, tag: 'AREA_PERIMETER' },   // 用周长去乘
                { value: area, tag: 'COPY_GIVEN' }              // 停在面积那一步
              ]),
              hint: '面积是 ' + area + ' 平方米，每平方米 ' + rate + ' 千克，再乘一次。',
              teach: [
                '面积：' + L + ' × ' + W + ' = ' + area + '（平方米）',
                area + ' × ' + rate + ' = ' + total + '（千克）'
              ]
            }
          ],
          facts: { kind: 'area-rate', L: L, W: W, rate: rate, area: area, expect: total }
        };
      }
    };
  }

  // 双归一：两台机器一起算（教材 P64 归一问题的进阶）
  //
  // 普通归一只要除一次；这里"几台机器"和"几小时"两层都要除掉。
  // 最常见的错法就是只除一个条件就交卷 —— 所以 NO_UNIT_STEP 占两根探针：
  // 只除以台数、只除以小时数，是两个数，也是两句话。
  function familyUnitDouble(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var machines = spec.machines(rng);
        var hours = spec.hours(rng);
        // 台数和小时数不能撞上：相等时"只除以台数"和"只除以小时数"是同一个数，
        // 两根探针并成一根，孩子到底错在哪边就分不出来了
        for (var i = 0; i < 30 && hours === machines; i++) hours = spec.hours(rng);
        var per = spec.per(rng);
        var total = machines * hours * per;
        var allPerHour = machines * per;   // 全部机器 1 小时的产量

        return {
          stem: machines + ' 台机器 ' + hours + ' 小时一共加工 ' + total +
            ' 个零件。平均 1 台机器 1 小时加工多少个零件？',
          steps: [
            {
              id: 'per-hour', tier: 1, type: 'number',
              prompt: machines + ' 台机器 1 小时一共加工多少个零件？',
              answer: allPerHour,
              distractors: dedupeDistractors(allPerHour, [
                { value: total / machines, tag: 'NO_UNIT_STEP' },   // 除错了那一边
                { value: total, tag: 'COPY_GIVEN' }
              ]),
              hint: '先只看"时间"这一层：把 ' + hours + ' 小时除掉。',
              teach: [total + ' ÷ ' + hours + ' = ' + allPerHour + '（个）']
            },
            {
              id: 'next', tier: 2, type: 'choice',
              prompt: '接下来还要除以几？',
              answer: 1,
              options: shuffle(rng, [
                { value: 1, label: '机器的台数', tag: null },
                { value: 2, label: '刚才除过的小时数', tag: 'NO_UNIT_STEP' }
              ]),
              hint: '要的是"每台机器"的量，剩下的那一层就是台数。',
              teach: ['时间除掉了，再除台数，才落到"每台每小时"']
            },
            {
              id: 'final', tier: 0, type: 'number',
              prompt: '1 台机器 1 小时加工多少个零件？',
              answer: per,
              distractors: dedupeDistractors(per, [
                { value: total / machines, tag: 'NO_UNIT_STEP' },   // 只除了台数
                { value: total / hours, tag: 'NO_UNIT_STEP' },      // 只除了小时
                { value: allPerHour, tag: 'COPY_GIVEN' }            // 停在中间那一步
              ]),
              hint: '两层都要除：先除小时数，再除台数。',
              teach: [
                total + ' ÷ ' + hours + ' = ' + allPerHour + '（' + machines + ' 台 1 小时的）',
                allPerHour + ' ÷ ' + machines + ' = ' + per + '（1 台 1 小时的）'
              ]
            }
          ],
          facts: {
            // 和这一课其他题同一个族（unit-rate），只是多一层：mode = 'double'。
            // 测试那边按 mode 分派检查，双归一的检查也写在一起。
            kind: 'unit-rate', mode: 'double',
            machines: machines, hours: hours, total: total, expect: per
          }
        };
      }
    };
  }

  /* ============================================================
     卷子题型（第四单元 两、三位数乘两位数）
     ------------------------------------------------------------
     上面所有模板考的是"会不会算"，而《单元检测试卷》第四单元六段里的
     填一填 / 判一判 / 选一选 / 找规律，考的是"会不会想"：

       判一判：两个因数末尾一共有几个 0，积的末尾就一定有几个 0。（　）
       判一判：306 × 25，十位上的 2 乘 306 得 612，表示 612 个十。（　）
       选一选：45 × □6 的积是四位数，□ 里最小填几？
       选一选：与 208 × 30 的结果不相等的是（　）
       找规律：12 × 18 = 216，26 × 24 = 624 …… 31 × 39 = ?

     这些题一道都不用"算出个大数"，但四段加起来占了卷面一半的分。
     原来的模板一条都覆盖不到 —— 孩子练得再顺，一上卷子照样掉。

     所以这一批不追难度，追的是"题型和卷子对得上"。难度值按档位放：
     辨析类落在巩固/挑战，找规律落在拓展（它就是教材 P53 那一层）。

     判断题也走错因探针：说错的那一句，按它错在哪给标签，
     不笼统记一个"判断错" —— 判反了和判对了是两件完全不同的事。
     ============================================================ */

  // 判一判①：积末尾 0 的个数，是否等于两个因数末尾 0 的个数之和
  // 这是本单元最经典的一句"看着对、其实常错"的话：
  // 25 × 40 = 1000，两个因数末尾一共只有 1 个 0，积末尾却有 3 个。
  function familyJudgeZeroRule(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        // 一半出"有效部分自己带 0"的（这句话就错），一半出不带的（这句话就对）
        var hidden = rng() < 0.5;
        var aCore, bCore;
        if (hidden) {
          var pairs = [[25, 4], [15, 2], [5, 6], [125, 8], [25, 8], [15, 4], [35, 2]];
          var pk = pairs[Math.floor(rng() * pairs.length)];
          aCore = pk[0]; bCore = pk[1];
        } else {
          // 有效部分的积本身不能是整十数，否则这句话就成了"对"，
          // 而且孩子也说不清它到底为什么对
          var guard = 0;
          do {
            aCore = pickCore(rng, 12, 98);
            bCore = pickCore(rng, 12, 98);
            guard++;
          } while ((aCore * bCore) % 10 === 0 && guard < 300);
        }
        var aZeros = pickInt(rng, 0, 1);
        var bZeros = pickInt(rng, 0, 1);
        if (aZeros + bZeros === 0) bZeros = 1;   // 至少要有一个 0，否则这题不是在问末尾 0

        var a = aCore * Math.pow(10, aZeros);
        var b = bCore * Math.pow(10, bZeros);
        var core = aCore * bCore;
        var answer = a * b;
        var totalZeros = aZeros + bZeros;
        var realZeros = countZeros(answer);
        var isTrue = realZeros === totalZeros;

        return {
          stem: '因为 ' + a + ' 和 ' + b + ' 的末尾一共有 ' + totalZeros + ' 个 0，' +
            '所以 ' + a + ' × ' + b + ' 的积的末尾也有 ' + totalZeros + ' 个 0。（判断对错）',
          steps: [
            {
              id: 'calc', tier: 1, type: 'number',
              prompt: '先不看末尾的 0：' + aCore + ' × ' + bCore + ' = ?',
              answer: core,
              distractors: [],
              hint: '把两个因数末尾的 0 都先去掉，只算前面的部分。',
              teach: [aCore + ' × ' + bCore + ' = ' + core]
            },
            {
              id: 'final', tier: 0, type: 'choice',
              prompt: '这句话对不对？',
              answer: isTrue ? 1 : 2,
              options: shuffle(rng, [
                { value: 1, label: '对', tag: isTrue ? null : 'TRAILING_ZERO_RULE' },
                { value: 2, label: '错', tag: isTrue ? 'ZERO_RULE_TOO_STRICT' : null }
              ]),
              hint: '自己算一算这个积到底是多少，再数它末尾有几个 0。',
              teach: [
                '① ' + aCore + ' × ' + bCore + ' = ' + core,
                '② 补上 ' + totalZeros + ' 个 0，积是 ' + answer,
                '③ ' + answer + ' 的末尾其实有 ' + realZeros + ' 个 0，' +
                  (isTrue
                    ? '和两个因数末尾 0 的个数一样，所以这句话对。'
                    : '比两个因数末尾 0 的个数多 —— 因为 ' + core + ' 自己末尾就带了 0，所以这句话是错的。')
              ]
            }
          ],
          facts: { kind: 'judge-zero', a: a, b: b, expect: isTrue ? 1 : 2, isTrue: isTrue }
        };
      }
    };
  }

  // 判一判②：用十位上的数去乘，得到的是"多少个十"还是"多少个一"
  // 卷子原题：306 × 25 中，十位上的 2 乘 306 得 612，表示 612 个十。（　）
  // 这一问不考计算，考的是"这一行数字站在哪一位上" —— 竖式里最容易含糊的一步。
  function familyJudgePlaceValue(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var a = pickInt(rng, 103, 989);          // 三位数被乘数
        var d = pickInt(rng, 2, 9);              // 乘数十位上的数
        var u = pickInt(rng, 1, 9);
        var b = d * 10 + u;
        var p = a * d;
        var sayTen = rng() < 0.5;                // true = 说"个十"（对），false = 说"个一"（错）
        var unit = sayTen ? '十' : '一';

        return {
          stem: '计算 ' + a + ' × ' + b + ' 时，用十位上的 ' + d + ' 去乘 ' + a + ' 得 ' + p +
            '，这个 ' + p + ' 表示 ' + p + ' 个' + unit + '。（判断对错）',
          steps: [
            {
              id: 'calc', tier: 1, type: 'number',
              prompt: '先算 ' + a + ' × ' + d + ' = ?',
              answer: p,
              distractors: [],
              hint: '十位上的 ' + d + ' 去乘被乘数的每一位。',
              teach: [a + ' × ' + d + ' = ' + p]
            },
            {
              id: 'final', tier: 0, type: 'choice',
              prompt: '这句话对不对？',
              answer: sayTen ? 1 : 2,
              options: shuffle(rng, [
                { value: 1, label: '对', tag: sayTen ? null : 'PLACE_UNIT_OVER' },
                { value: 2, label: '错', tag: sayTen ? 'PLACE_UNIT' : null }
              ]),
              hint: '想一想：用十位上的数乘出来的那一行，写的时候末尾要让出一个位置给谁？',
              teach: [
                '用个位去乘，得的是"多少个一"；用十位去乘，得的是"多少个十"。',
                p + ' 个十 = ' + (p * 10) + '，所以这一行末尾要空一位再写。',
                sayTen ? '题目说的是"个十"，这句话是对的。' : '题目说的是"个一"，应该是"个十"，所以这句话是错的。'
              ]
            }
          ],
          facts: { kind: 'judge-place', a: a, b: b, expect: sayTen ? 1 : 2, isTrue: sayTen }
        };
      }
    };
  }

  // 选一选①：积是几位数
  // 卷子原题：两位数乘两位数，积可能是（　）位数；三位数乘两位数，积最少是（　）位数。
  // 孩子容易记死"一定四位" —— 而 10 × 10 = 100 正好是三位。
  function familyDigitCount(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        // 两位数乘两位数，积绝大多数是四位数 —— 均匀取数的话这道题永远只有一个答案，
        // 问了等于没问。所以一半的机会取"小的一对"（11~31 相乘一定还是三位数），
        // 让三/四位数各占一半，这道题才有区分度。
        var small = spec.small && rng() < 0.5;
        var a = small ? pickInt(rng, spec.small.aMin, spec.small.aMax) : pickInt(rng, spec.aMin, spec.aMax);
        var b = small ? pickInt(rng, spec.small.bMin, spec.small.bMax) : pickInt(rng, spec.bMin, spec.bMax);
        var p = a * b;
        var n = String(p).length;

        var cands = [n, n - 1, n + 1, n + 2].filter(function (v) { return v >= 3 && v <= 6; }).slice(0, 3);
        var options = shuffle(rng, cands).map(function (v) {
          return { value: v, label: v + ' 位数', tag: v === n ? null : 'DIGIT_COUNT_WRONG' };
        });

        return {
          stem: '不计算，判断 ' + a + ' × ' + b + ' 的积是几位数。',
          steps: [
            {
              id: 'lo', tier: 1, type: 'number',
              prompt: '这类数里最小的一对相乘：' + spec.loA + ' × ' + spec.loB + ' = ?',
              answer: spec.loA * spec.loB,
              distractors: [],
              hint: '先看"最少能有几位"，再看具体这道题。',
              teach: [spec.loA + ' × ' + spec.loB + ' = ' + (spec.loA * spec.loB)]
            },
            {
              id: 'hi', tier: 1, type: 'number',
              prompt: '最大的一对相乘：' + spec.hiA + ' × ' + spec.hiB + ' = ?',
              answer: spec.hiA * spec.hiB,
              distractors: [],
              hint: '最大的这一类数相乘，就是这类题位数最多的那一头。',
              teach: [spec.hiA + ' × ' + spec.hiB + ' = ' + (spec.hiA * spec.hiB)]
            },
            {
              id: 'final', tier: 0, type: 'choice',
              prompt: a + ' × ' + b + ' 的积是几位数？',
              answer: n,
              options: options,
              hint: '先估一估它落在哪一头：这类数最小的一对、最大的一对。',
              teach: [
                '最小 ' + spec.loA + ' × ' + spec.loB + ' = ' + (spec.loA * spec.loB),
                '最大 ' + spec.hiA + ' × ' + spec.hiB + ' = ' + (spec.hiA * spec.hiB),
                '所以这类题的积只可能是几位数之间的那几个；' + a + ' × ' + b + ' = ' + p + '，是 ' + n + ' 位数。'
              ]
            }
          ],
          facts: { kind: 'digit-count', a: a, b: b, expect: n }
        };
      }
    };
  }

  // 选一选②：□ 里最小填几（逆向）
  // 卷子原题：45 × □6 的积是四位数，□ 里最小填（　）。
  // 正着是"算出来看几位"，倒着是"要凑够几位，先得大到多少" —— 这是两种思维。
  function familyMinDigit(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var u = spec.tail;
        var a, d = null, i;
        for (var t = 0; t < 400; t++) {
          a = pickInt(rng, spec.aMin, spec.aMax);
          d = null;
          for (i = 1; i <= 9; i++) {
            var val = a * (i * 10 + u);
            if (val >= 1000) { d = i; break; }
          }
          // 要保证：填 1 不够四位数（所以不是白送），填 9 也不会超成五位数
          if (d !== null && d >= 2 && a * (90 + u) <= 9999) break;
          d = null;
        }
        if (d === null) d = 2;

        var first = a * (10 + u);       // 填 1 的时候
        var atMin = a * (d * 10 + u);   // 填到最小的那个 d
        var distractors = dedupeDistractors(d, [
          { value: d - 1, tag: 'MIN_DIGIT_WRONG' },
          { value: d + 1, tag: 'MIN_DIGIT_WRONG' }
        ]);

        return {
          stem: a + ' × □' + u + ' 的积是四位数，□ 里最小填几？',
          steps: [
            {
              id: 'try1', tier: 1, type: 'number',
              prompt: '先试试 □ 填 1：' + a + ' × ' + (10 + u) + ' = ?',
              answer: first,
              distractors: [],
              hint: '□ 从最小的 1 开始，一个一个往上试。',
              teach: [a + ' × ' + (10 + u) + ' = ' + first + '，' + String(first).length + ' 位数，还不够。']
            },
            {
              id: 'final', tier: 0, type: 'number',
              prompt: '□ 里最小填几？',
              answer: d,
              distractors: distractors,
              hint: '接着往上试：填 2、填 3…… 哪一个先够四位数，就是它。',
              teach: [
                '填 1 时 ' + a + ' × ' + (10 + u) + ' = ' + first + '，是 ' + String(first).length + ' 位数，不够；',
                '填 ' + d + ' 时 ' + a + ' × ' + (d * 10 + u) + ' = ' + atMin + '，正好四位数。',
                '所以 □ 里最小填 ' + d + '。'
              ]
            }
          ],
          facts: { kind: 'min-digit', a: a, b: d * 10 + u, expect: d }
        };
      }
    };
  }

  // 选一选③：与某个算式结果不相等的是哪一个
  // 卷子原题：与 208 × 30 的结果不相等的是（　）A.208×3×10 B.2080×3 C.208×3×3
  // 三个选项里两个是"同一个积换了个样子"，一个是真变了 —— 考的是等价变形。
  function familyNotEqual(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var a = pickInt(rng, 104, 309);
        var k = pickInt(rng, 2, 9);
        var n = k * 10;
        // a × k × 3 一定不等于 a × n（除非 3 = 10），所以它永远是"不相等"的那个
        var opts = shuffle(rng, [
          { value: 1, label: a + ' × ' + k + ' × 10', same: true },
          { value: 2, label: (a * 10) + ' × ' + k, same: true },
          { value: 3, label: a + ' × ' + k + ' × 3', same: false }
        ]);
        var answer = 0;
        opts.forEach(function (o) { if (!o.same) answer = o.value; });

        return {
          stem: '下面各式中，与 ' + a + ' × ' + n + ' 的结果不相等的是（　）。',
          steps: [
            {
              id: 'base', tier: 1, type: 'number',
              prompt: '先算原式：' + a + ' × ' + n + ' = ?',
              answer: a * n,
              distractors: [],
              hint: '先把原来那个算式算出来，再逐个去对。',
              teach: [a + ' × ' + n + ' = ' + (a * n)]
            },
            {
              id: 'final', tier: 0, type: 'choice',
              prompt: '哪个算式的结果和 ' + (a * n) + ' 不相等？',
              answer: answer,
              options: opts.map(function (o) {
                return { value: o.value, label: o.label, tag: o.same ? 'EQUIV_WRONG' : null };
              }),
              hint: '一个因数乘几、另一个因数除以几，积不变；两个因数都乘，积要乘两次。',
              teach: [
                '原式 ' + a + ' × ' + n + ' = ' + (a * n),
                a + ' × ' + k + ' × 10 = ' + (a * n) + '（把 ' + n + ' 拆成 ' + k + ' × 10）',
                (a * 10) + ' × ' + k + ' = ' + (a * n) + '（' + a + ' 乘 10、' + n + ' 除以 10，积不变）',
                a + ' × ' + k + ' × 3 = ' + (a * k * 3) + '，它比原式少了 3 倍多，只有它不相等。'
              ]
            }
          ],
          // 这里不写 expect：正确答案的标签是算式（"153 × 7 × 3"），
          // 引擎测试会把标签里的 "a × b" 拆出来和 expect 相乘对比，
          // 写一个序号进 expect 只会让它比出一个假失败。
          facts: { kind: 'equiv', a: a, b: n }
        };
      }
    };
  }

  // 找规律：头同尾合十（教材 P53 那一层，卷子第五段原题）
  // 12 × 18 = 216：头 1 × (1+1) = 2 写前面，尾 2 × 8 = 16 写后面。
  // 最容易漏的是"尾相乘不满 10 要补 0"：31 × 39 → 尾 1 × 9 = 9，要写成 09，答案是 1209。
  function familyHeadTail(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var t = pickInt(rng, 2, 9);       // 相同的十位
        var u1 = pickInt(rng, 1, 9);
        var u2 = 10 - u1;                  // 两个个位相加正好是 10
        var a = t * 10 + u1;
        var b = t * 10 + u2;
        var head = t * (t + 1);
        var tail = u1 * u2;
        var answer = head * 100 + tail;
        if (tail >= 10) answer = head * 100 + tail;

        var distractors = dedupeDistractors(answer, [
          { value: head * 100 + (tail % 10), tag: 'HEAD_TAIL_WRONG' },   // 尾没补 0
          { value: t * t * 100 + tail, tag: 'HEAD_TAIL_WRONG' },         // 头忘了 +1
          { value: a * b + 10, tag: 'HEAD_TAIL_WRONG' }
        ]);

        return {
          stem: '观察：12 × 18 = 216，26 × 24 = 624，43 × 47 = 2021。' +
            '照这样的规律，' + a + ' × ' + b + ' = ?',
          steps: [
            {
              id: 'head', tier: 1, type: 'number',
              prompt: '头乘（头 + 1）：' + t + ' × ' + (t + 1) + ' = ?',
              answer: head,
              distractors: [],
              hint: '十位上的数，乘"它自己加 1"。',
              teach: [t + ' × ' + (t + 1) + ' = ' + head]
            },
            {
              id: 'tail', tier: 1, type: 'number',
              prompt: '两个个位相乘：' + u1 + ' × ' + u2 + ' = ?',
              answer: tail,
              distractors: [],
              hint: '两个个位相加正好是 10，把它们相乘。',
              teach: [u1 + ' × ' + u2 + ' = ' + tail]
            },
            {
              id: 'final', tier: 0, type: 'number',
              prompt: a + ' × ' + b + ' = ?',
              answer: answer,
              distractors: distractors,
              hint: '前面写 ' + head + '，后面写 ' + (tail < 10 ? '0' + tail : tail) + '。',
              teach: [
                '头：' + t + ' × ' + (t + 1) + ' = ' + head,
                '尾：' + u1 + ' × ' + u2 + ' = ' + tail,
                '拼起来：' + head + ' 和 ' + tail + ' → ' + answer +
                  (tail < 10 ? '（尾不满 10，要补 0 占位，写成 0' + tail + '）' : '')
              ]
            }
          ],
          facts: { kind: 'head-tail', a: a, b: b, expect: answer }
        };
      }
    };
  }

  /* ============================ 模板清单 ============================ */
  // 每个 spec 都是一个经过手调难度的"骨架"，参数在其中随机。
  //
  // 方法是按"题型"给的，不是按知识点给的。这一点很要紧：
  // 「盯住 0」适用于所有"因数末尾有 0"的题（20×30、250×40、348×20 都是先算有效部分再补 0），
  // 而「拆开看」只适用于乘数末尾没有 0、必须拆成两部分的题（250×24）。
  // 一开始我把方法挂在知识点上，结果同一个知识点里的题被判成了两种方法 —— 那是错的。
  /* ==================== 陷阱 / 转折模板族 ====================
   * 这一类题的难点不在计算，在"读题"和"判断"：
   * 陷阱埋在题干层（多余条件、隐含拐点、动态钟面、单位混排、反问），
   * 干扰项仍然各对应一条真实错误路径 —— 归因数据不能因为题变刁就变脏。 */

  // 族：题里塞了一组用不上的条件 —— 考的是"挑量"，不是计算。
  // 问橘子就只算橘子：把苹果那摊也乘进去的孩子，错因落在他真的走了那一步。
  function familyExtraInfo(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var perO = pickInt(rng, 12, 28);   // 每箱橘子个数（要用的）
        var boxO = pickInt(rng, 3, 6);     // 橘子的箱数（要用的）
        var perA = pickInt(rng, 15, 30);   // 每箱苹果个数（多余）
        var boxA = pickInt(rng, 2, 5);     // 苹果的箱数（多余）
        var ans = perO * boxO;
        var distractors = dedupeDistractors(ans, [
          { value: ans + perA * boxA, tag: 'EXTRA_INFO_USED' },  // 把两摊都算了
          { value: perO * perA, tag: 'QUANTITY_WRONG' },         // 两个"每"数相乘
          { value: boxA * perO, tag: 'QUANTITY_WRONG' }          // 拿错箱数
        ]);
        // 干扰项撞车（数太小凑巧相等）时补一个"差一点"的数
        if (distractors.length < 2) {
          distractors = dedupeDistractors(ans, distractors.concat([
            { value: ans + 10, tag: 'CORE_CALC' },
            { value: ans - (ans > 10 ? 10 : 1), tag: 'CORE_CALC' }
          ]));
        }
        return {
          stem: '商店运来 ' + boxO + ' 箱橘子，每箱 ' + perO + ' 个；' +
            '还运来 ' + boxA + ' 箱苹果，每箱 ' + perA + ' 个。' +
            '运来的橘子一共有多少个？',
          steps: [
            {
              id: 'pick', tier: 1, type: 'choice',
              prompt: '算橘子一共多少个，要用到哪些数？',
              answer: 1,
              options: shuffle(rng, [
                { value: 1, label: '橘子的箱数和每箱个数', tag: null },
                { value: 2, label: '两种水果的箱数', tag: 'EXTRA_INFO_USED' },
                { value: 3, label: '四种数都用上', tag: 'EXTRA_INFO_USED' }
              ]),
              hint: '题目问的是橘子。跟苹果有关的数，这道题用不上。',
              teach: [
                '问的是橘子，就只用橘子的条件：' + boxO + ' 箱、每箱 ' + perO + ' 个',
                '苹果的条件这道题用不到 —— 会读题的孩子不会白算一遍'
              ]
            },
            {
              id: 'final', tier: 0, type: 'number',
              prompt: '橘子一共有多少个？',
              answer: ans,
              distractors: distractors,
              hint: '每箱 ' + perO + ' 个，有 ' + boxO + ' 箱 —— 每份数 × 份数。',
              teach: [
                '每箱 ' + perO + ' 个 × ' + boxO + ' 箱 = ' + ans + '（个）'
              ]
            }
          ],
          facts: { kind: 'extra-info', perO: perO, boxO: boxO, perA: perA, boxA: boxA, expect: ans }
        };
      }
    };
  }

  // 族：算完还要做"够不够"的判断 —— 最后一步是判断，不是计算。
  // 陷阱在两处：余数是"贴不下的照片"不是"空位"；差 2 张不叫"正好"。
  function familyEnoughJudge(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var per = pickInt(rng, 6, 9);      // 每本贴几张
        var books = pickInt(rng, 4, 6);    // 几本相册
        var extra = pickInt(rng, 1, 4);    // 差几张（保证不够，就差一点点）
        var total = per * books + extra;   // 照片总数
        var cap = per * books;
        var opts = [
          { value: 1, label: '不够，还差 ' + extra + ' 张', tag: null },
          { value: 2, label: '够，正好贴完', tag: 'BOUND_JUDGE' },
          { value: 3, label: '够，还剩 ' + extra + ' 张空位', tag: 'REMAINDER_IGNORED' },
          { value: 4, label: '不够，差 ' + (extra + 2) + ' 张', tag: 'SUB_CALC' }
        ];
        return {
          stem: '每本相册贴 ' + per + ' 张照片，一共有 ' + total + ' 张照片。' +
            books + ' 本这样的相册，够贴吗？',
          steps: [
            {
              id: 'cap', tier: 1, type: 'number',
              prompt: books + ' 本相册一共能贴多少张？',
              answer: cap,
              distractors: dedupeDistractors(cap, [
                { value: per + books, tag: 'QUANTITY_WRONG' },
                { value: cap * 10, tag: 'ZERO_HIGH' }
              ]),
              hint: '每本 ' + per + ' 张，有 ' + books + ' 本。',
              teach: [per + ' × ' + books + ' = ' + cap + '（张）']
            },
            {
              id: 'judge', tier: 0, type: 'choice',
              prompt: '贴得下吗？',
              answer: 1,
              options: shuffle(rng, opts),
              hint: '拿能贴的张数和照片总数比一比，多出来的那几张往哪儿放？',
              teach: [
                per + ' × ' + books + ' = ' + cap + '，照片有 ' + total + ' 张',
                total + ' 比 ' + cap + ' 多 ' + extra + ' 张 —— 这几张没有地方贴，所以不够'
              ]
            }
          ],
          facts: { kind: 'enough-judge', per: per, books: books, extra: extra, total: total, cap: cap, expect: 1 }
        };
      }
    };
  }

  // 族：跨知识点综合 —— 面积（06-01）算完，再走一遍单价 × 数量（05-01）。
  // 转折点在"问的是钱，不是面积"：把面积当答案、拿面积乘单价的孩子各有各的错因。
  // 挂在 05-01（最后一步考的是数量关系）；面积那步的错因走 stepTags。
  function familyAreaThenPrice(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var a = pickInt(rng, 2, 5) * 10;       // 长（整十厘米）
        var b = pickInt(rng, 1, 3) * 10;       // 宽（整十厘米）
        var area = a * b;                      // 一块的面积（平方厘米）
        // 总价不能和面积撞（比如 4 元 × 50 块 = 200，正好 20 × 10 的面积）：
        // 撞了"停在面积那一步"的干扰项就会被去重掉，探针白放
        var price, pieces, total;
        do {
          price = pickInt(rng, 3, 6);          // 每块多少元
          pieces = pickInt(rng, 4, 6) * 10;    // 一共多少块
          total = price * pieces;
        } while (total === area);
        return {
          stem: '一种地砖长 ' + a + ' 厘米、宽 ' + b + ' 厘米，每块 ' + price + ' 元。' +
            '铺一个台面正好用了 ' + pieces + ' 块，这个台面的地砖一共花了多少元？',
          steps: [
            {
              id: 'area', tier: 1, type: 'choice',
              prompt: '一块地砖的面积是多少平方厘米？',
              answer: area,
              options: shuffle(rng, [
                { value: area, label: area + ' 平方厘米', tag: null },
                { value: 2 * (a + b), label: (2 * (a + b)) + ' 平方厘米', tag: 'AREA_PERIMETER' },
                { value: a * 10 * b, label: (a * 10 * b) + ' 平方厘米', tag: 'UNIT_MISMATCH' }
              ]),
              hint: '长方形面积 = 长 × 宽。单位都是厘米，直接乘。',
              teach: [
                a + ' × ' + b + ' = ' + area + '（平方厘米）'
              ]
            },
            {
              id: 'final', tier: 0, type: 'number',
              prompt: '地砖一共花了多少元？',
              answer: total,
              distractors: dedupeDistractors(total, [
                { value: area, tag: 'COPY_GIVEN' },              // 停在面积那一步
                { value: area * price, tag: 'QUANTITY_WRONG' },  // 拿面积去乘单价
                { value: total + 10, tag: 'CORE_CALC' }
              ]),
              hint: '题目问的是钱：每块 ' + price + ' 元，一共 ' + pieces + ' 块。',
              teach: [
                '一块的面积是 ' + area + ' 平方厘米 —— 但买地砖算的是钱',
                '每块 ' + price + ' 元 × ' + pieces + ' 块 = ' + total + '（元）'
              ]
            }
          ],
          facts: { kind: 'area-then-price', a: a, b: b, price: price, pieces: pieces, area: area, expect: total }
        };
      }
    };
  }

  // 族：钟面上的夹角 —— 3:30 不是 90°，分针走的时候时针也在走。
  // "动态钟面"的经典陷阱：直觉答案（按整点算）恰好是错的那个。
  function familyClockAngle(spec) {
    // 干扰项按 h 手工定好：几个经典错值在不同 h 下会撞在一起，
    // 现算容易撞车。每个 h 的四个值两两不同、都是正数。
    var TRAPS = {
      2: { frozen: 120, grid: 90, sub: 135 },
      3: { frozen: 90, grid: 60, sub: 105 },
      4: { frozen: 60, grid: 30, sub: 75 }
    };
    var HOURS = [2, 3, 4];
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var h = HOURS[Math.floor(rng() * HOURS.length)];
        var t = TRAPS[h];
        // 正确答案：分针指 6（180°），时针在 h 和 h+1 正中间（h×30° + 15°）。
        // 夹角 = 180 - (h×30 + 15)：h=2 是 105，h=3 是 75，h=4 是 45。
        var ans = 180 - (h * 30 + 15);
        return {
          stem: h + ' 时 30 分，钟面上时针和分针的夹角（小角）是多少度？',
          steps: [
            {
              id: 'hand', tier: 1, type: 'choice',
              prompt: h + ' 时 30 分，时针指在哪里？',
              answer: 2,
              options: shuffle(rng, [
                { value: 1, label: '正好指着 ' + h, tag: 'HAND_FROZEN' },
                { value: 2, label: h + ' 和 ' + (h + 1) + ' 的正中间', tag: null },
                { value: 3, label: '正好指着 ' + (h + 1), tag: 'HAND_FROZEN' }
              ]),
              hint: '30 分是半小时。这半小时里，时针自己也在往前走。',
              teach: [
                '分针从 12 走到 6 的这半小时里，时针也在走',
                '半小时正好是半个大格，时针在 ' + h + ' 和 ' + (h + 1) + ' 的正中间'
              ]
            },
            {
              id: 'final', tier: 0, type: 'choice',
              prompt: '时针和分针的夹角是多少度？',
              answer: ans,
              options: shuffle(rng, [
                { value: ans, label: ans + '°', tag: null },
                { value: t.frozen, label: t.frozen + '°', tag: 'HAND_FROZEN' },
                { value: t.grid, label: t.grid + '°', tag: 'CLOCK_GRID' },
                { value: t.sub, label: t.sub + '°', tag: 'SUB_CALC' }
              ]),
              hint: '分针指 6，对应 180°；先算出时针在多少度，再用 180° 减它。',
              teach: [
                '分针指 6，对应 180°；时针在 ' + h + ' 和 ' + (h + 1) + ' 的正中间，是 ' + (h * 30 + 15) + '°',
                '夹角 = 180° - ' + (h * 30 + 15) + '° = ' + ans + '°'
              ]
            }
          ],
          facts: { kind: 'clock-angle', h: h, expect: ans }
        };
      }
    };
  }

  // 族：长和宽的单位不一样 —— 陷阱不在乘法，在"先换算"。
  function familyAreaUnitMix(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var a, b;
        // 周长干扰项 = (a+b)×2×100，不能和面积撞：a×b = 2(a+b) 会在 4×4、6×3 撞上
        do {
          a = pickInt(rng, 4, 9);
          b = pickInt(rng, 3, 8);
        } while (a * b === 2 * (a + b));
        var sqm = a * b;        // 平方米
        var ans = sqm * 100;    // 平方分米
        var opts = [
          { value: ans, label: ans + ' 平方分米', tag: null },
          { value: sqm, label: sqm + ' 平方分米', tag: 'UNIT_MISMATCH' },       // 没换算直接乘
          { value: sqm * 10, label: (sqm * 10) + ' 平方分米', tag: 'AREA_UNIT_RATE' },  // 进率记成 10
          { value: 2 * (a + b) * 100, label: (2 * (a + b) * 100) + ' 平方分米', tag: 'AREA_PERIMETER' } // 算成周长
        ];
        return {
          stem: '一块长方形广告牌，长 ' + a + ' 米、宽 ' + b + ' 米。它的面积是多少平方分米？',
          steps: [
            {
              id: 'convert', tier: 1, type: 'number',
              prompt: a + ' 米 = ? 分米',
              answer: a * 10,
              distractors: dedupeDistractors(a * 10, [
                { value: a, tag: 'UNIT_MISMATCH' },
                { value: a * 100, tag: 'UNIT_CONVERT_DIR' }
              ]),
              hint: '1 米 = 10 分米。米换成分米，要乘进率。',
              teach: [a + ' × 10 = ' + (a * 10) + '（分米）']
            },
            {
              id: 'final', tier: 0, type: 'choice',
              prompt: '面积是多少平方分米？',
              answer: ans,
              options: shuffle(rng, opts),
              hint: '先把长和宽换成同一种单位，再算长 × 宽。',
              teach: [
                a + ' 米 = ' + (a * 10) + ' 分米，' + b + ' 米 = ' + (b * 10) + ' 分米',
                (a * 10) + ' × ' + (b * 10) + ' = ' + ans + '（平方分米）',
                '也可以先算 ' + sqm + ' 平方米，再乘进率 100'
              ]
            }
          ],
          facts: { kind: 'area-unit-mix', a: a, b: b, expect: ans }
        };
      }
    };
  }

  // 族：反过来问 —— 不问积是多少，问积的末尾有几个 0。
  // 经典陷阱：250 × 40，孩子只数因数末尾的 0（2 个），
  // 忘了有效部分自己还带着 0（25 × 4 = 100，又 2 个）。
  function familyZeroCountAsk(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var a = pickCore(rng, 12, 49) * 10;   // 末尾恰好 1 个 0 的两三位数
        var b = pickCore(rng, 2, 9) * 10;     // 末尾恰好 1 个 0 的两位数
        var prod = a * b;
        var ans = countZeros(prod);
        var zA = countZeros(a), zB = countZeros(b);
        var wrongs = dedupeDistractors(ans, [
          { value: zA + zB, tag: 'FORGOT_ZEROS' },        // 只数因数末尾的 0
          { value: ans - 1, tag: 'ZERO_COUNT_LOW' },
          { value: ans + 1, tag: 'ZERO_COUNT_HIGH' },
          { value: zA + zB + 1, tag: 'FORGOT_ZEROS' }
        ]).filter(function (d) { return d.value > 0; });
        // 撞车后不足两个就从小正整数里补
        var pool = [1, 2, 3, 4, 5, 6];
        var i = 0;
        while (wrongs.length < 2 && i < pool.length) {
          if (pool[i] !== ans) wrongs.push({ value: pool[i], tag: 'ZERO_COUNT_LOW' });
          i++;
        }
        return {
          stem: '不列竖式，直接想一想：' + a + ' × ' + b + ' 的积的末尾一共有几个 0？',
          steps: [
            {
              // 步骤 id 刻意不叫 'core'：那是对应性测试里"乘法链"的识别标记，
              // 这道题的最终答案是个数（0 的个数），不满足"末尾多 0 积多 0"那条链。
              id: 'plain', tier: 1, type: 'number',
              prompt: '去掉末尾的 0，先算：' + (a / 10) + ' × ' + (b / 10) + ' = ?',
              answer: (a / 10) * (b / 10),
              distractors: [],
              hint: '先把两个因数末尾的 0 都拿掉，算前面的有效部分。',
              teach: [(a / 10) + ' × ' + (b / 10) + ' = ' + ((a / 10) * (b / 10))]
            },
            {
              id: 'final', tier: 0, type: 'choice',
              prompt: '积的末尾一共有几个 0？',
              answer: ans,
              options: shuffle(rng, [{ value: ans, label: ans + ' 个', tag: null }].concat(
                wrongs.map(function (d) {
                  return { value: d.value, label: d.value + ' 个', tag: d.tag };
                }))),
              hint: '有效部分的积自己末尾可能就带着 0，把它们和要补的 0 加在一起数。',
              teach: [
                '有效部分 ' + (a / 10) + ' × ' + (b / 10) + ' = ' + ((a / 10) * (b / 10)) + '，它末尾有 ' + countZeros((a / 10) * (b / 10)) + ' 个 0',
                '两个因数末尾一共 ' + (zA + zB) + ' 个 0',
                '所以积的末尾一共 ' + ans + ' 个 0'
              ]
            }
          ],
          facts: { kind: 'zero-count', a: a, b: b, prod: prod, expect: ans }
        };
      }
    };
  }

  /* ============ 平测题型（第一、二、三、五、六、七单元） ============
   * 2026-11 补。孩子说"比学校平测的水平还低"，竖式笔算现实里天天练、这里不做，
   * 补的是平测卷子上真正占分的那几类：
   *   第一单元  计数单位的进率、改写写法辨析（= 还是 ≈）
   *   第二单元  倍角、对折、补成整角、三角尺叠放
   *   第三单元  相交成的四个角、过一点画垂线的条数、平行线间的距离
   *   第五单元  相遇、两种包装比单价、剩下的钱还能买几个
   *   第六单元  长增加后面积增加多少、铺地砖、边长扩大面积变几倍、粉刷扣门窗、单位选择
   *   第七单元  三项一起问、一格代表几合适
   *
   * 写这批题的规矩和前面一样：干扰项必须是真实的错路，凑不出来就不凑。
   * 另外这批题都不用 a / b 两个因数，所以 facts 里带 kind + expect，
   * 让答案校验走"程序算出的那个值"这条分支。
   */

  // ---- 第一单元 A：1 亿里有几个十（百/千万） ----
  function familyCarryUnit(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var pairs = [
          { from: '千万', times: 10, levels: 1 },
          { from: '百万', times: 100, levels: 2 },
          { from: '十万', times: 1000, levels: 3 },
          { from: '万', times: 10000, levels: 4 }
        ];
        var p = pairs[pickInt(rng, 0, pairs.length - 1)];
        var wrongs = [
          { value: p.times * 10, tag: 'CARRY_ZERO_COUNT' },
          { value: p.times / 10, tag: 'CARRY_ZERO_COUNT' },
          { value: p.levels, tag: 'CARRY_LEVEL_OFF' }
        ];
        return {
          stem: '1 亿里面有多少个' + p.from + '？',
          steps: [
            {
              id: 'rate', tier: 1, type: 'choice',
              prompt: '相邻两个计数单位之间的进率是（　　）。',
              answer: 10,
              options: shuffle(rng, [
                { value: 10, label: '10', tag: null },
                { value: 100, label: '100', tag: 'CARRY_LEVEL_OFF' },
                { value: 1000, label: '1000', tag: 'CARRY_LEVEL_OFF' }
              ]),
              hint: '满十就进一：十个一万是十万，十个十万是一百万。',
              teach: ['相邻两个计数单位之间，都是"十个凑成一个"，进率是 10。']
            },
            {
              id: 'count', tier: 0, type: 'number',
              prompt: '1 亿里面有多少个' + p.from + '？',
              answer: p.times,
              distractors: dedupeDistractors(p.times, wrongs),
              hint: '把单位按顺序排一遍：个、十、百、千、万、十万、百万、千万、亿，数一数 1 亿和它隔了几级。',
              teach: [
                '个、十、百、千、万、十万、百万、千万、亿 —— 相邻两个单位进率是 10',
                '1 亿和' + p.from + '隔了 ' + p.levels + ' 级',
                '所以 1 亿里面有 ' + p.times + ' 个' + p.from
              ]
            }
          ],
          facts: { kind: 'carry-unit', from: p.from, times: p.times, expect: p.times }
        };
      }
    };
  }

  /* ============================ 读法工具 ============================
   * 把数字转成中文读法（"读作 XXX"），只用于万以上数读法的选择题。
   * 规则对齐教案《万以上数的读法》：
   *   先分级（每四位一级，亿级/万级/个级），从高位读起；
   *   亿级读完加"亿"，万级读完加"万"，个级不加；
   *   每级末尾的 0 不读；中间的 0（单个或连续多个）只读一个"零"。
   * 只支持到亿级（< 10^12），四年级上册的读法题最多考到亿级。
   */
  var CN_DIGIT = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  var CN_SMALL = ['', '十', '百', '千'];

  // 读一个四位以内的数（0~9999），返回中文，不带"万/亿"。
  // 内部处理：这一级自己的末尾 0 不读，中间连续 0 只读一个"零"。
  function readFour(s) {
    var n = parseInt(s, 10);
    if (n === 0) return '';
    var out = '';
    var len = s.length;
    var needZero = false;
    for (var i = 0; i < len; i++) {
      var d = parseInt(s[i], 10);
      var pos = len - 1 - i;
      if (d === 0) {
        // 看后面还有没有非零数字，有的话这个 0 要读（记一个待读的零）
        var tail = s.slice(i + 1);
        var hasNonZero = /[1-9]/.test(tail);
        if (hasNonZero) needZero = true;
      } else {
        if (needZero) { out += '零'; needZero = false; }
        // 中文读数："一十"要读成"十"（开头的一省略），但"十一"、"一百"里的"一"要保留。
        // 只省略"十"位上的"一"（即 pos===1 且 d===1，且这是该级的最高位）。
        if (d === 1 && pos === 1 && out === '') {
          out += CN_SMALL[pos];
        } else {
          out += CN_DIGIT[d] + CN_SMALL[pos];
        }
      }
    }
    return out;
  }

  function numberToChinese(n) {
    var s = String(n);
    var groups = [];
    for (var i = s.length; i > 0; i -= 4) {
      groups.unshift(s.slice(Math.max(0, i - 4), i));
    }
    // groups 从高位到低位；unitNames 按"个级/万级/亿级"排，索引从低位算
    var unitNames = ['', '万', '亿'];
    var out = '';
    var skippedZeroGroup = false; // 前面是否跳过了全 0 的一级
    for (var g = 0; g < groups.length; g++) {
      var gstr = groups[g];
      var gval = parseInt(gstr, 10);
      var unitIdx = groups.length - 1 - g; // 0=个级 1=万级 2=亿级
      var unitName = unitNames[unitIdx] || '';
      if (gval === 0) {
        // 这一级全 0：不读，但要记住"跳过了"，等下一级非零时补一个零
        // （只有当 out 已经有内容，即前面有更高的非零级时，才需要补零）
        if (out !== '') skippedZeroGroup = true;
        continue;
      }
      var part = readFour(gstr);
      // 跨级补零：前面跳过了全 0 的一级，且本级读法不是以"零"开头
      if (skippedZeroGroup && out !== '' && part.charAt(0) !== '零') {
        out += '零';
      }
      out += part + unitName;
      skippedZeroGroup = false;
    }
    return out;
  }

  // ---- 第一单元 C：万以上数的读法（课本 P4，选择题型）----
  // 读法题没法让孩子输入汉字答案，做成"读作哪句对"的选择题。
  // 干扰项用经典读错法（见 READ_* 错因标签）。
  function familyReadNumber(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var n = spec.makeNumber(rng);
        var right = numberToChinese(n);

        // 干扰项从"读错法"里造。每种错法都是"改正确读法里的一处"，
        // 保证选项只在那一处错，孩子选错就能归到对应错因。
        var wrongs = [];

        // 错法 1：中间连续 0 读多了 —— 把正确读法里的一个"零"变成"零零"（或额外塞零）。
        // 只有当正确读法里本来就含"零"时才有意义，否则跳过。
        var midZeroWrong = right.indexOf('零') >= 0 ? right.replace('零', '零零') : null;
        if (midZeroWrong) {
          wrongs.push({ label: midZeroWrong, tag: 'READ_MID_ZERO_MANY' });
        }

        // 错法 2：读完一级漏加"万"或"亿"。
        var levelWrong = null;
        if (right.indexOf('亿') > 0) {
          levelWrong = right.replace('亿', '');
        } else if (right.indexOf('万') > 0) {
          levelWrong = right.replace('万', '');
        }
        if (levelWrong && levelWrong !== right) {
          wrongs.push({ label: levelWrong, tag: 'READ_LEVEL_MISS' });
        }

        // 错法 3：每级末尾的 0 读出来了 —— 在某级末尾补一个"零"。
        // 具体做法：找到"万"或"亿"后面紧跟着数字的位置，前面不该读零却读出来。
        // 简化：在正确读法里，若某处"万/亿"前面没有"零"，则在其后插一个"零"，
        // 模拟"把万级末尾的 0 读出来"。这里用更稳的做法：直接对 n 的某级末尾 0 造假。
        var tailZeroWrong = makeReadTailZeroWrong(n, right);
        if (tailZeroWrong && tailZeroWrong !== right) {
          wrongs.push({ label: tailZeroWrong, tag: 'READ_TAIL_ZERO' });
        }

        // 去重，最多取 2 个干扰项（宁缺毋滥）
        var seen = {}, pickWrongs = [];
        wrongs.forEach(function (w) {
          if (!w || seen[w.label] || w.label === right) return;
          seen[w.label] = 1;
          pickWrongs.push(w);
        });
        pickWrongs = shuffle(rng, pickWrongs).slice(0, 2);

        // 组装选项：正确 + 干扰
        var opts = [{ value: 1, label: right, tag: null }];
        pickWrongs.forEach(function (w, i) {
          opts.push({ value: i + 2, label: w.label, tag: w.tag });
        });

        return {
          stem: n + ' 读作下面哪一句？',
          steps: [
            {
              id: 'group', tier: 1, type: 'choice',
              prompt: '读数之前，第一步该做什么？',
              answer: 1,
              options: shuffle(rng, [
                { value: 1, label: '先分级（每四位一级）', tag: null },
                { value: 2, label: '从最左边一位直接读', tag: 'READ_LEVEL_MISS' },
                { value: 3, label: '从个位往左读', tag: 'READ_LEVEL_MISS' }
              ]),
              hint: '万以上的数要先分级，才能看清 0 在哪一级。',
              teach: ['读数先分级，从右边起每四位分一级。']
            },
            {
              id: 'read', tier: 0, type: 'choice',
              prompt: n + ' 读作（　　）',
              answer: 1,
              options: shuffle(rng, opts),
              hint: '从高位读起，每级末尾的 0 不读，中间的 0 只读一个"零"。',
              teach: [
                '① 先分级：' + formatGroups(n),
                '② 从高位读起，亿级读完加"亿"，万级读完加"万"',
                '③ 每级末尾的 0 不读，中间连续 0 只读一个"零"',
                '④ 所以 ' + n + ' 读作：' + right
              ]
            }
          ],
          facts: { kind: 'read-number', n: n, right: right, expect: 1 }
        };
      }
    };
  }

  // 造"把每级末尾的 0 读出来"这个错法。
  // 规则：在某一级末尾、且该级不是最高级的情况下，该级读作应该"多读一个零"。
  // 更简单可靠的做法：找正确读法里"万"或"亿"字，如果它前面的部分本身不含"零"，
  // 就在"万/亿"字后面（也就是下一级开始处）塞一个"零"，模拟"把这一级末尾的 0 读出来"。
  function makeReadTailZeroWrong(n, right) {
    // 直接在数字上做：看某级末尾是否有 0（该级值能被 10 整除且不为 0），
    // 有的话，正确读法里那一位是不读的，我们造一个"读出来了"的版本。
    var s = String(n);
    var groups = [];
    for (var i = s.length; i > 0; i -= 4) groups.unshift(s.slice(Math.max(0, i - 4), i));
    // 找第一个"末尾有 0 且非 0"的级（从低位找，最自然的读错点是万级或个级末尾）
    for (var g = groups.length - 1; g >= 0; g--) {
      var gstr = groups[g];
      var gval = parseInt(gstr, 10);
      if (gval !== 0 && gval % 10 === 0 && gstr.length >= 2) {
        // 这一级末尾是 0，正确读法里这个 0 不读。造一个"读出来"的版本：
        // 在该级读法末尾追加"零"。
        var unitIdx = groups.length - 1 - g;
        var unitName = ['', '万', '亿'][unitIdx] || '';
        var part = readFour(gstr); // 末尾 0 已被省略
        var wrongPart = part + '零'; // 把末尾的 0 读出来
        // 重建整个读法
        var out = '';
        for (var g2 = 0; g2 < groups.length; g2++) {
          var g2str = groups[g2];
          var g2val = parseInt(g2str, 10);
          var u2 = ['', '万', '亿'][groups.length - 1 - g2] || '';
          if (g2val === 0) continue;
          var p2 = (g2 === g) ? wrongPart : readFour(g2str);
          out += p2 + u2;
        }
        return out;
      }
    }
    return null;
  }

  // 把数字按四位一级用空格/分隔符展示，用于 teach 提示
  function formatGroups(n) {
    var s = String(n);
    var groups = [];
    for (var i = s.length; i > 0; i -= 4) groups.unshift(s.slice(Math.max(0, i - 4), i));
    return groups.join(' ');
  }

  // 数一个数"读作"时一共要读几个"零"。
  // 规则：中间的 0（单个或连续多个）每处读一个"零"，每级末尾的 0 不读。
  // 用 numberToChinese 的结果数"零"字的个数最省事，也最不容易错。
  function countReadZeros(n) {
    var zh = numberToChinese(n);
    var cnt = 0;
    for (var i = 0; i < zh.length; i++) {
      if (zh[i] === '零') cnt++;
    }
    return cnt;
  }

  // ---- 第一单元 D：读法里的"读几个零"（原题试卷反复考的辨析）----
  // 不给"读作"全文，只问"读作要读几个零"。这比"选读法"更难一步：
  // 孩子得自己在脑子里读完整个数、数出零的个数，而不是在选项里认出来。
  function familyReadZeroCount(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var n = spec.makeNumber(rng);
        var right = countReadZeros(n);
        // 干扰项：多一个零（把某处中间 0 读多）、少一个零（漏读一处）
        var opts = [
          { value: right, label: right + ' 个', tag: null },
          { value: right + 1, label: (right + 1) + ' 个', tag: 'READ_MID_ZERO_MANY' },
          { value: Math.max(0, right - 1), label: Math.max(0, right - 1) + ' 个', tag: 'READ_MISS_ZERO' }
        ];
        // 去重（right 可能为 0，right-1 会是 0 重复）
        var seen = {}, clean = [];
        opts.forEach(function (o) {
          if (seen[o.value]) return;
          seen[o.value] = 1;
          clean.push(o);
        });
        return {
          stem: n + ' 读作的时候，一共要读几个"零"？',
          steps: [
            {
              id: 'group', tier: 1, type: 'choice',
              prompt: '读数之前先做什么？',
              answer: 1,
              options: shuffle(rng, [
                { value: 1, label: '先分级（每四位一级）', tag: null },
                { value: 2, label: '直接从最左边一位读', tag: 'READ_LEVEL_MISS' },
                { value: 3, label: '从个位往左读', tag: 'READ_LEVEL_MISS' }
              ]),
              hint: '万以上的数要先分级，才能看清哪些 0 在末尾、哪些在中间。',
              teach: ['读数先分级，从右边起每四位分一级。']
            },
            {
              id: 'count', tier: 0, type: 'choice',
              prompt: n + ' 读作时一共读几个"零"？',
              answer: right,
              options: shuffle(rng, clean),
              hint: '先在心里把这个数读完，再数出现了几次"零"。',
              teach: [
                '① ' + n + ' 分级：' + formatGroups(n),
                '② 读作：' + numberToChinese(n),
                '③ 里面一共读了 ' + right + ' 个"零"'
              ]
            }
          ],
          facts: { kind: 'read-zero-count', n: n, right: right, expect: right }
        };
      }
    };
  }

  // ---- 综合与实践：身份证编码读码（课本 P25，选择题型）----
  // 只做"读码"（能判分），不做"自主设计编码"（没法判分）。
  // 三类问法各对应一种读错：第 17 位判性别、7~14 位判生日、前 6 位判地址。
  function familyIdCard(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        // 生成一个合法结构的 18 位身份证号（前 6 地址、中间 8 生日、15~17 顺序、18 校验）
        var addr = pickInt(rng, 110000, 659999);          // 6 位地址码（随便一个六位数即可，真实省市区码从 11~65 开头）
        var year = pickInt(rng, 1980, 2015);
        var month = pickInt(rng, 1, 12);
        var monthStr = (month < 10 ? '0' : '') + month;
        var day = pickInt(rng, 1, 28);
        var dayStr = (day < 10 ? '0' : '') + day;
        var seq = pickInt(rng, 0, 999);                   // 15~17 位，共 3 位
        var seqStr = ('00' + seq).slice(-3);
        var check = pickInt(rng, 0, 9);                   // 校验码（这里只做示意，不严格按模 11 算）
        var id = '' + addr + year + monthStr + dayStr + seqStr + check;

        // 第 17 位（seqStr 的第 3 位）判性别
        var sexDigit = parseInt(seqStr.charAt(2), 10);
        var isMale = sexDigit % 2 === 1;

        var q = spec.ask(rng, { id: id, year: year, month: month, day: day, addr: addr, isMale: isMale, sexDigit: sexDigit });

        return {
          stem: spec.stem.replace('{id}', id),
          steps: [
            {
              id: 'seg', tier: 1, type: 'choice',
              prompt: '身份证 18 位数字，一共分成几段？',
              answer: 4,
              options: shuffle(rng, [
                { value: 4, label: '4 段', tag: null },
                { value: 3, label: '3 段', tag: 'CODE_SEG_WRONG' },
                { value: 2, label: '2 段', tag: 'CODE_SEG_WRONG' }
              ]),
              hint: '前 6 位地址、7~14 位生日、15~17 位顺序码、第 18 位校验码，正好四段。',
              teach: ['身份证分四段：地址码、出生日期码、顺序码、校验码。']
            },
            {
              id: 'ask', tier: 0, type: 'choice',
              prompt: q.prompt,
              answer: q.answer,
              options: shuffle(rng, q.options),
              hint: q.hint,
              teach: q.teach
            }
          ],
          facts: { kind: 'id-card', id: id, expect: q.answer, askType: spec.askType }
        };
      }
    };
  }

  // ---- 第一单元 B：改写写法辨析（48 万 / 480 万 / ≈ 48 万）----
  function familyRewritePick(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var k = pickInt(rng, 12, 98);
        var raw = k * 10000;
        var wrongs = [
          { label: raw + ' = ' + (k * 10) + ' 万', tag: 'UNIT_ZERO_MORE' },
          { label: raw + ' ≈ ' + k + ' 万', tag: 'EQUAL_SIGN_WRONG' },
          { label: raw + ' = ' + k, tag: 'NOT_IN_UNIT' }
        ];
        var opts = [{ value: 1, label: raw + ' = ' + k + ' 万', tag: null }];
        shuffle(rng, wrongs).slice(0, 2).forEach(function (w, i) {
          opts.push({ value: i + 2, label: w.label, tag: w.tag });
        });

        return {
          stem: '把 ' + raw + ' 改写成用"万"作单位的数，下面哪种写法是对的？',
          steps: [
            {
              id: 'zeros', tier: 1, type: 'choice',
              prompt: '改写成用"万"作单位，要把末尾的几位去掉？',
              answer: 4,
              options: shuffle(rng, [
                { value: 4, label: '末尾四位', tag: null },
                { value: 5, label: '末尾五位', tag: 'UNIT_ZERO_MORE' },
                { value: 3, label: '末尾三位', tag: 'UNIT_ZERO_FEW' }
              ]),
              hint: '一万是 1 后面跟四个零，"万"这个单位本身就占着四位。',
              teach: ['万位和个位之间夹着四位（个、十、百、千），所以去掉末尾四位，剩下的就是多少个万。']
            },
            {
              id: 'pick', tier: 0, type: 'choice',
              prompt: '哪种写法是对的？',
              answer: 1,
              options: shuffle(rng, opts),
              hint: '改写只是换个说法，数的大小一点没变 —— 所以"等于"还是"约等于"，看两边是不是同一个数。',
              teach: [
                raw + ' 去掉末尾四位是 ' + k + '，所以 ' + raw + ' = ' + k + ' 万',
                '写"≈"表示数变了（省掉了尾数），这道题一个尾数也没省'
              ]
            }
          ],
          facts: { kind: 'rewrite-pick', raw: raw, k: k, expect: k }
        };
      }
    };
  }

  // ---- 第一单元 C：哪个数最接近 36 万 ----
  function familyNearestWan(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var w = pickInt(rng, 12, 89);
        var base = w * 10000;
        var best = pickInt(rng, 1, 30) * 100;          // 最近的差（100~3000）
        var used = {};
        used[best] = 1;
        var others = [];
        while (others.length < 3) {
          var d = best + pickInt(rng, 2, 40) * 100;
          if (used[d]) continue;
          used[d] = 1;
          others.push(rng() < 0.5 ? -d : d);
        }
        var cands = [base + best].concat(others.map(function (d) { return base + d; }));
        var opts = shuffle(rng, cands).map(function (v) {
          return { value: v, label: String(v), tag: v === base + best ? null : 'WRONG_DIGIT' };
        });
        var right = opts.filter(function (o) { return !o.tag; })[0];

        return {
          stem: '下面哪个数最接近 ' + w + ' 万？',
          steps: [
            {
              id: 'expand', tier: 1, type: 'number',
              prompt: w + ' 万写成普通写法是多少？',
              answer: base,
              distractors: dedupeDistractors(base, [
                { value: w * 1000, tag: 'UNIT_ZERO_FEW' },
                { value: w * 100000, tag: 'UNIT_ZERO_MORE' }
              ]),
              hint: '"万"就是在这个数后面补四个零。',
              teach: [w + ' 万 = ' + w + ' 后面补四个 0 = ' + base]
            },
            {
              id: 'pick', tier: 0, type: 'choice',
              prompt: '哪个数最接近 ' + w + ' 万？',
              answer: right.value,
              options: opts,
              hint: '把每个数都减一减 ' + base + '，差最小的那个最近。',
              teach: [
                w + ' 万 = ' + base,
                '离 ' + base + ' 最近的是 ' + (base + best) + '，只差 ' + best
              ]
            }
          ],
          facts: { kind: 'nearest-wan', w: w, base: base, best: base + best, expect: base + best }
        };
      }
    };
  }

  // ---- 第二单元 A：一个角的 2 倍（先算度数，再判类别）----
  function familyDoubleAngle(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var deg = pickInt(rng, 18, 84);
        var twice = deg * 2;
        var name = twice === 90 ? '直角' : (twice < 90 ? '锐角' : '钝角');
        var idx = twice === 90 ? 2 : (twice < 90 ? 1 : 3);
        return {
          stem: '一个角是 ' + deg + '°。它的 2 倍是多少度？这个角是什么角？',
          steps: [
            {
              id: 'twice', tier: 1, type: 'number',
              prompt: deg + '° 的 2 倍是多少度？',
              answer: twice,
              distractors: dedupeDistractors(twice, [
                { value: deg * 3, tag: 'TRI_CALC' },
                { value: deg + 2, tag: 'TRI_CALC' }
              ]),
              hint: '2 倍就是两个这样的角合起来，用乘法。',
              teach: [deg + ' × 2 = ' + twice + '°']
            },
            {
              id: 'kind', tier: 0, type: 'choice',
              prompt: twice + '° 的角是（　　）。',
              answer: idx,
              options: shuffle(rng, [
                { value: 1, label: '锐角', tag: twice < 90 ? null : (twice > 90 ? 'TYPE_REVERSE' : 'RIGHT_CONFUSE') },
                { value: 2, label: '直角', tag: twice === 90 ? null : 'RIGHT_CONFUSE' },
                { value: 3, label: '钝角', tag: twice > 90 ? null : (twice < 90 ? 'TYPE_REVERSE' : 'FLAT_AS_OBTUSE') }
              ]),
              hint: '先和直角比一比：比直角小、正好、还是比直角大。',
              teach: [
                '比直角小的是锐角，正好 90° 是直角，比直角大又不到 180° 的是钝角',
                twice + '° 是' + name
              ]
            }
          ],
          facts: { kind: 'double-angle', deg: deg, twice: twice, expect: twice }
        };
      }
    };
  }

  // ---- 第二单元 B：对折两次，每份多少度 ----
  function familyFoldAngle(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var pool = [80, 100, 120, 140, 160];
        var deg = pool[pickInt(rng, 0, pool.length - 1)];
        var half = deg / 2;
        var quarter = deg / 4;
        return {
          stem: '把一个 ' + deg + '° 的角对折，使它的两条边完全重合，折痕把这个角分成两个一样大的角；' +
            '再把折出来的角对折一次。这时每个角是多少度？',
          steps: [
            {
              id: 'half', tier: 1, type: 'number',
              prompt: '第一次对折后，每个角是多少度？',
              answer: half,
              distractors: dedupeDistractors(half, [
                { value: deg, tag: 'FOLD_NOT_HALF' },
                { value: deg - 2, tag: 'TRI_CALC' }
              ]),
              hint: '两条边完全重合，就是把这个角平均分成两份。',
              teach: [deg + ' ÷ 2 = ' + half + '°']
            },
            {
              id: 'quarter', tier: 0, type: 'number',
              prompt: '再对折一次，每个角是多少度？',
              answer: quarter,
              distractors: dedupeDistractors(quarter, [
                { value: half, tag: 'FOLD_ONCE_ONLY' },
                { value: deg, tag: 'FOLD_NOT_HALF' }
              ]),
              hint: '又对折了一次，份数翻倍，每一份就再小一半。',
              teach: [
                '第一次对折：' + deg + ' ÷ 2 = ' + half + '°',
                '第二次对折：' + half + ' ÷ 2 = ' + quarter + '°'
              ]
            }
          ],
          facts: { kind: 'fold-angle', deg: deg, half: half, expect: quarter }
        };
      }
    };
  }

  // ---- 第二单元 C：和另一个角合起来正好是一个整角 ----
  function familyAngleToWhole(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var wholes = [
          { deg: 90, name: '直角', tip: '直角是 90°，就是三角尺上那个方方正正的角。' },
          { deg: 180, name: '平角', tip: '平角是转半圈，也就是两个直角合起来。' },
          { deg: 360, name: '周角', tip: '周角是转一整圈，也就是两个平角合起来。' }
        ];
        var w = wholes[pickInt(rng, 0, wholes.length - 1)];
        // 已知角别取到贴着整角的边（163° 配平角这种），那不是"合起来"，是"几乎一样大"
        var deg = pickInt(rng, 20, Math.min(w.deg - 40, Math.floor(w.deg * 0.7)));
        var ans = w.deg - deg;
        return {
          stem: '一个角是 ' + deg + '°，它和另一个角合起来正好是一个' + w.name + '。另一个角是多少度？',
          steps: [
            {
              id: 'whole', tier: 1, type: 'choice',
              prompt: w.name + '是多少度？',
              answer: w.deg,
              options: shuffle(rng, [
                { value: 90, label: '90°', tag: w.deg === 90 ? null : 'WHOLE_ANGLE_WRONG' },
                { value: 180, label: '180°', tag: w.deg === 180 ? null : 'WHOLE_ANGLE_WRONG' },
                { value: 360, label: '360°', tag: w.deg === 360 ? null : (w.deg === 180 ? 'ROUND_FLAT_MIX' : 'ROUND_MISUSE') }
              ]),
              hint: '先想清楚这个整角是转了多少：四分之一圈、半圈，还是一整圈。',
              teach: [w.tip]
            },
            {
              id: 'rest', tier: 0, type: 'number',
              prompt: '另一个角是多少度？',
              answer: ans,
              distractors: dedupeDistractors(ans, [
                { value: w.deg + deg, tag: 'ADD_NOT_SUB' },
                { value: deg, tag: 'COPY_GIVEN' }
              ]),
              hint: '整角减去已知的这一块，剩下的就是另一块。',
              teach: [
                w.name + '是 ' + w.deg + '°',
                w.deg + ' - ' + deg + ' = ' + ans + '°'
              ]
            }
          ],
          facts: { kind: 'angle-to-whole', deg: deg, whole: w.deg, expect: ans }
        };
      }
    };
  }

  // ---- 第二单元 D：两个三角尺的角叠在一起，没重合的那一块 ----
  function familyTriOverlap(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var combos = [[30, 45], [30, 60], [30, 90], [45, 60], [45, 90], [60, 90]];
        var c = combos[pickInt(rng, 0, combos.length - 1)];
        var small = c[0], big = c[1];
        var ans = big - small;
        return {
          stem: '用一副三角尺，把一个 ' + small + '° 的角和一个 ' + big + '° 的角叠在一起，' +
            small + '° 的角整个落在 ' + big + '° 的角里面。两个角没有重合的那一块是多少度？',
          steps: [
            {
              id: 'how', tier: 1, type: 'choice',
              prompt: '没重合的那一块，是把这两个角怎么样算出来的？',
              answer: 2,
              options: shuffle(rng, [
                { value: 1, label: '加起来', tag: 'ADD_NOT_SUB' },
                { value: 2, label: '相减', tag: null },
                { value: 3, label: '相乘', tag: 'COMBO_WRONG' }
              ]),
              hint: '小的那个整个躲在大的里面，外面多出来的那一圈才是没重合的。',
              teach: ['一个角整个落在另一个角里面，多出来的部分 = 大角 - 小角。']
            },
            {
              id: 'rest', tier: 0, type: 'number',
              prompt: '没重合的那一块是多少度？',
              answer: ans,
              distractors: dedupeDistractors(ans, [
                { value: big + small, tag: 'ADD_NOT_SUB' },
                { value: big, tag: 'COPY_GIVEN' }
              ]),
              hint: '大角减去小角，剩下的就是没被盖住的那一块。',
              teach: [big + '° - ' + small + '° = ' + ans + '°']
            }
          ],
          facts: { kind: 'tri-overlap', small: small, big: big, expect: ans }
        };
      }
    };
  }

  // ---- 第三单元 A：两条直线相交成四个角（对顶相等、邻角互补）----
  function familyCrossAngles(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var deg = pickInt(rng, 20, 80);
        var rest = 180 - deg;
        return {
          stem: '两条直线相交，其中一个角是 ' + deg + '°。和它相对的那个角、和它相邻的那个角，各是多少度？',
          steps: [
            {
              id: 'opposite', tier: 1, type: 'number',
              prompt: '和它相对的那个角是多少度？',
              answer: deg,
              distractors: dedupeDistractors(deg, [
                { value: rest, tag: 'OPPOSITE_AS_NEIGHBOR' },
                { value: deg * 2, tag: 'NEIGHBOR_SAME' }
              ]),
              hint: '相对的两个角是同一组对顶角，大小一模一样，不用算。',
              teach: ['两条直线相交，相对的两个角叫对顶角，度数相等。']
            },
            {
              id: 'next', tier: 0, type: 'number',
              prompt: '和它相邻的那个角是多少度？',
              answer: rest,
              distractors: dedupeDistractors(rest, [
                { value: deg, tag: 'NEIGHBOR_SAME' },
                { value: 360 - deg, tag: 'OPPOSITE_AS_NEIGHBOR' }
              ]),
              hint: '相邻的两个角正好拼成一条直线，合起来是一个平角。',
              teach: [
                '相邻两个角合起来是 180°',
                '180° - ' + deg + '° = ' + rest + '°'
              ]
            }
          ],
          facts: { kind: 'cross-angles', deg: deg, rest: rest, expect: rest }
        };
      }
    };
  }

  // ---- 第三单元 B：过一点画垂线，能画几条 ----
  function familyPerpCount(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        return {
          stem: '过直线外的 1 个点，画已知直线的垂线。这样的垂线能画几条？',
          steps: [
            {
              id: 'foot', tier: 1, type: 'choice',
              prompt: '从这一点向这条直线画垂线，垂足有几个？',
              answer: 1,
              options: shuffle(rng, [
                { value: 1, label: '一个', tag: null },
                { value: 2, label: '两个', tag: 'PERP_ONLY_ONE' },
                { value: 3, label: '无数个', tag: 'PERP_ONLY_ONE' }
              ]),
              hint: '垂足是垂线和直线碰上的那个点。从这一点垂直下去，碰上直线的位置就那一处。',
              teach: ['从直线外一点向直线作垂线，垂足只有一个。']
            },
            {
              id: 'lines', tier: 0, type: 'choice',
              prompt: '这样的垂线能画几条？',
              answer: 1,
              options: shuffle(rng, [
                { value: 1, label: '一条', tag: null },
                { value: 2, label: '两条', tag: 'PERP_ONLY_ONE' },
                { value: 3, label: '无数条', tag: 'PERP_ONLY_ONE' }
              ]),
              hint: '垂足定死了，过的点也定死了，两点之间的那条直线就只有一条。',
              teach: ['过直线外一点，有且只有一条直线和已知直线垂直。']
            }
          ],
          facts: { kind: 'perp-count', expect: 1 }
        };
      }
    };
  }

  // ---- 第三单元 C：平行线之间的垂直线段处处相等 ----
  function familyParallelEqual(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var len = pickInt(rng, 3, 12);
        var n = pickInt(rng, 4, 6);
        var total = len * n;
        return {
          stem: '两条平行线之间画了 ' + n + ' 条垂直线段，其中一条长 ' + len +
            ' 厘米。这 ' + n + ' 条垂直线段一共长多少厘米？',
          steps: [
            {
              id: 'equal', tier: 1, type: 'choice',
              prompt: '平行线之间的这些垂直线段，长度有什么关系？',
              answer: 1,
              options: shuffle(rng, [
                { value: 1, label: '都一样长', tag: null },
                { value: 2, label: '位置越靠边越长', tag: 'DISTANCE_CONFUSE' },
                { value: 3, label: '每条都不一样', tag: 'DISTANCE_CONFUSE' }
              ]),
              hint: '两条平行线永远不相交，它们之间的"宽度"哪里都一样。',
              teach: ['两条平行线之间的距离处处相等，所以中间的垂直线段都一样长。']
            },
            {
              id: 'total', tier: 0, type: 'number',
              prompt: '这 ' + n + ' 条垂直线段一共长多少厘米？',
              answer: total,
              distractors: dedupeDistractors(total, [
                { value: len + n, tag: 'SUM_WRONG' },
                { value: len, tag: 'COPY_GIVEN' }
              ]),
              hint: '每条都一样长，一共几条就乘几。',
              teach: [
                '每条都是 ' + len + ' 厘米，一共 ' + n + ' 条',
                len + ' × ' + n + ' = ' + total + '（厘米）'
              ]
            }
          ],
          facts: { kind: 'parallel-equal', len: len, n: n, expect: total }
        };
      }
    };
  }

  // ---- 第五单元 A：相遇求路程（速度和 × 时间）----
  function familyMeetDistance(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var v1 = pickInt(rng, 45, 85);
        var v2 = pickInt(rng, 35, 75);
        if (v2 === v1) v2 += 5;
        var t = pickInt(rng, 4, 12);
        var speedSum = v1 + v2;
        var dist = speedSum * t;
        return {
          stem: '小明和小红从两地同时出发，相向而行。小明每分钟走 ' + v1 + ' 米，小红每分钟走 ' +
            v2 + ' 米，' + t + ' 分钟后两人相遇。两地相距多少米？',
          steps: [
            {
              id: 'sum', tier: 1, type: 'number',
              prompt: '两人一分钟合起来走多少米？',
              answer: speedSum,
              distractors: dedupeDistractors(speedSum, [
                { value: Math.abs(v1 - v2), tag: 'MEET_SUM_WRONG' },
                { value: v1, tag: 'MEET_SINGLE_SPEED' }
              ]),
              hint: '相向而行，两个人是一起把这段路"吃掉"的，一分钟合起来走的就是两个速度加起来那么多。',
              teach: [v1 + ' + ' + v2 + ' = ' + speedSum + '（米）']
            },
            {
              id: 'dist', tier: 0, type: 'number',
              prompt: '两地相距多少米？',
              answer: dist,
              distractors: dedupeDistractors(dist, [
                { value: v1 * t, tag: 'MEET_SINGLE_SPEED' },
                { value: speedSum + t, tag: 'MEET_ADD_TIME' }
              ]),
              hint: '一分钟合起来走多少，走了几分钟就乘几。',
              teach: [
                '速度和 ' + speedSum + ' 米/分',
                speedSum + ' × ' + t + ' = ' + dist + '（米）'
              ]
            }
          ],
          facts: { kind: 'meet-dist', v1: v1, v2: v2, t: t, expect: dist }
        };
      }
    };
  }

  // ---- 第五单元 B：相遇求时间（总路程 ÷ 速度和）----
  function familyMeetTime(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var v1 = pickInt(rng, 45, 85);
        var v2 = pickInt(rng, 35, 75);
        if (v2 === v1) v2 += 5;
        var t = pickInt(rng, 3, 9);
        var speedSum = v1 + v2;
        var dist = speedSum * t;
        return {
          stem: '两地相距 ' + dist + ' 米。小明和小红同时从两地出发相向而行，小明每分钟走 ' +
            v1 + ' 米，小红每分钟走 ' + v2 + ' 米。几分钟后两人相遇？',
          steps: [
            {
              id: 'sum', tier: 1, type: 'number',
              prompt: '两人一分钟合起来走多少米？',
              answer: speedSum,
              distractors: dedupeDistractors(speedSum, [
                { value: Math.abs(v1 - v2), tag: 'MEET_SUM_WRONG' },
                { value: v1, tag: 'MEET_SINGLE_SPEED' }
              ]),
              hint: '两个人同时走，一分钟合起来走的就是两个速度加起来那么多。',
              teach: [v1 + ' + ' + v2 + ' = ' + speedSum + '（米）']
            },
            {
              id: 'time', tier: 0, type: 'number',
              prompt: '几分钟后两人相遇？',
              answer: t,
              distractors: dedupeDistractors(t, [
                { value: Math.max(1, Math.round(dist / v1)), tag: 'MEET_SINGLE_SPEED' },
                { value: Math.max(1, dist - speedSum), tag: 'MEET_SUM_WRONG' }
              ]),
              hint: '总路程里能装下几个"一分钟合起来走的路"，就是几分钟。',
              teach: [
                '路程 ÷ 速度和 = 相遇时间',
                dist + ' ÷ ' + speedSum + ' = ' + t + '（分钟）'
              ]
            }
          ],
          facts: { kind: 'meet-time', v1: v1, v2: v2, t: t, dist: dist, expect: t }
        };
      }
    };
  }

  // ---- 第五单元 C：两种包装比单价 ----
  function familyPackagePrice(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var bigN = 8, smallN = 5;
        var unitBig = pickInt(rng, 9, 19);
        var diff = pickInt(rng, 1, 4);
        var unitSmall = unitBig + diff;
        var totalBig = unitBig * bigN;
        var totalSmall = unitSmall * smallN;
        return {
          stem: '同一种饼干有两种包装：大包装 ' + bigN + ' 袋共 ' + totalBig + ' 元，小包装 ' +
            smallN + ' 袋共 ' + totalSmall + ' 元。买哪种包装更划算？每袋便宜多少元？',
          steps: [
            {
              id: 'big', tier: 1, type: 'number',
              prompt: '大包装每袋多少元？',
              answer: unitBig,
              distractors: dedupeDistractors(unitBig, [
                { value: totalBig - bigN, tag: 'PACKAGE_UNIT_RATE' },
                { value: totalBig, tag: 'COPY_GIVEN' }
              ]),
              hint: '一共多少钱，平均分到每一袋上，用除法。',
              teach: [totalBig + ' ÷ ' + bigN + ' = ' + unitBig + '（元）']
            },
            {
              id: 'small', tier: 1, type: 'number',
              prompt: '小包装每袋多少元？',
              answer: unitSmall,
              distractors: dedupeDistractors(unitSmall, [
                { value: totalSmall - smallN, tag: 'PACKAGE_UNIT_RATE' },
                { value: totalSmall, tag: 'COPY_GIVEN' }
              ]),
              hint: '同样是一共多少钱分到每一袋上。',
              teach: [totalSmall + ' ÷ ' + smallN + ' = ' + unitSmall + '（元）']
            },
            {
              id: 'which', tier: 0, type: 'number',
              prompt: '大包装比小包装每袋便宜多少元？',
              answer: diff,
              distractors: dedupeDistractors(diff, [
                { value: unitBig + unitSmall, tag: 'PACKAGE_DIRECTION' },
                { value: totalBig - totalSmall, tag: 'PACKAGE_DIRECTION' }
              ]),
              hint: '比较便不便宜，看的是每袋的钱，不是整包的总价。两个单价相减。',
              teach: [
                '大包装每袋 ' + unitBig + ' 元，小包装每袋 ' + unitSmall + ' 元',
                unitSmall + ' - ' + unitBig + ' = ' + diff + '（元），所以大包装更划算'
              ]
            }
          ],
          facts: { kind: 'package-price', unitBig: unitBig, unitSmall: unitSmall, expect: diff }
        };
      }
    };
  }

  // ---- 第五单元 D：剩下的钱还能买几个 ----
  function familyMoneyLeft(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var price = pickInt(rng, 8, 15);
        var n = pickInt(rng, 3, 5);
        var spent = price * n;
        var left = 100 - spent;
        // 保证还剩得下至少一本
        while (left < price) {
          price = Math.max(6, price - 2);
          spent = price * n;
          left = 100 - spent;
        }
        var canBuy = Math.floor(left / price);
        return {
          stem: '带 100 元去买笔记本，每本 ' + price + ' 元，买了 ' + n +
            ' 本。还剩多少元？剩下的钱最多还能买几本？',
          steps: [
            {
              id: 'spent', tier: 1, type: 'number',
              prompt: '买 ' + n + ' 本一共花了多少元？',
              answer: spent,
              distractors: dedupeDistractors(spent, [
                { value: price + n, tag: 'QUANTITY_WRONG' },
                { value: 100 - price, tag: 'LEFT_TOTAL_AS_LEFT' }
              ]),
              hint: '一本多少钱，买了几本，乘起来就是花掉的。',
              teach: [price + ' × ' + n + ' = ' + spent + '（元）']
            },
            {
              id: 'left', tier: 1, type: 'number',
              prompt: '还剩多少元？',
              answer: left,
              distractors: dedupeDistractors(left, [
                { value: 100, tag: 'LEFT_TOTAL_AS_LEFT' },
                { value: spent, tag: 'COPY_GIVEN' }
              ]),
              hint: '带去的钱减去花掉的，才是还剩的。',
              teach: ['100 - ' + spent + ' = ' + left + '（元）']
            },
            {
              id: 'buy', tier: 0, type: 'number',
              prompt: '剩下的钱最多还能买几本？',
              answer: canBuy,
              distractors: dedupeDistractors(canBuy, [
                { value: canBuy + 1, tag: 'REMAINDER_IGNORED' },
                { value: Math.floor(100 / price), tag: 'LEFT_TOTAL_AS_LEFT' }
              ]),
              hint: '用剩下的钱去除单价，除不尽的零头不够买一本，不能再算一本。',
              teach: [
                '剩下的钱：' + left + ' 元，每本 ' + price + ' 元',
                left + ' ÷ ' + price + ' = ' + canBuy + ' 余 ' + (left % price),
                '零头 ' + (left % price) + ' 元不够买一本，所以最多还能买 ' + canBuy + ' 本'
              ]
            }
          ],
          facts: { kind: 'money-left', price: price, left: left, expect: canBuy }
        };
      }
    };
  }

  // ---- 第六单元 A：长增加，宽不变，面积增加多少 ----
  function familyAreaGrow(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var l = pickInt(rng, 18, 32);
        var w = pickInt(rng, 12, 24);
        var add = pickInt(rng, 3, 9);
        var grow = add * w;
        return {
          stem: '一块长方形菜地长 ' + l + ' 米、宽 ' + w + ' 米。把长增加 ' + add +
            ' 米，宽不变。菜地的面积增加了多少平方米？',
          steps: [
            {
              id: 'newlen', tier: 1, type: 'number',
              prompt: '现在的长是多少米？',
              answer: l + add,
              distractors: dedupeDistractors(l + add, [
                { value: l, tag: 'COPY_GIVEN' },
                { value: add, tag: 'COPY_GIVEN' }
              ]),
              hint: '长增加了，就是在原来的长上再加一段。',
              teach: [l + ' + ' + add + ' = ' + (l + add) + '（米）']
            },
            {
              id: 'grow', tier: 0, type: 'number',
              prompt: '面积增加了多少平方米？',
              answer: grow,
              distractors: dedupeDistractors(grow, [
                { value: (l + add) * w, tag: 'AREA_GROW_WRONG' },
                { value: add * l, tag: 'AREA_GROW_USE_LENGTH' }
              ]),
              hint: '多出来的是一条窄窄的长条：它的长是增加的这段，宽还是原来的宽。',
              teach: [
                '多出来的那一条面积 = 增加的长 × 原来的宽',
                add + ' × ' + w + ' = ' + grow + '（平方米）'
              ]
            }
          ],
          facts: { kind: 'area-grow', l: l, w: w, add: add, expect: grow }
        };
      }
    };
  }

  // ---- 第六单元 B：铺地砖（先统一单位，再除）----
  function familyTileCount(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var sizes = [4, 5, 10];
        var s = sizes[pickInt(rng, 0, sizes.length - 1)];
        var l, w;
        // 让"房间面积（平方分米）÷ 每块砖面积"一定能除尽
        for (var i = 0; i < 200; i++) {
          l = pickInt(rng, 5, 8);
          w = pickInt(rng, 3, 6);
          if ((l * w * 100) % (s * s) === 0) break;
        }
        var roomDm = l * w * 100;
        var tileDm = s * s;
        var blocks = roomDm / tileDm;
        return {
          stem: '一个房间长 ' + l + ' 米、宽 ' + w + ' 米。用边长 ' + s +
            ' 分米的方砖铺地，需要多少块？',
          steps: [
            {
              id: 'room', tier: 1, type: 'number',
              prompt: '房间的面积是多少平方分米？',
              answer: roomDm,
              distractors: dedupeDistractors(roomDm, [
                { value: l * w, tag: 'TILE_UNIT_MISS' },
                { value: (l + w) * 2, tag: 'AREA_PERIMETER' }
              ]),
              hint: '房间的长宽是米，地砖是分米 —— 先把房间面积换成平方分米。一平方米是一百平方分米。',
              teach: [
                l + ' × ' + w + ' = ' + (l * w) + '（平方米）',
                l * w + ' 平方米 = ' + roomDm + ' 平方分米'
              ]
            },
            {
              id: 'tile', tier: 1, type: 'number',
              prompt: '每块方砖的面积是多少平方分米？',
              answer: tileDm,
              distractors: dedupeDistractors(tileDm, [
                { value: s * 4, tag: 'TILE_SIZE_WRONG' },
                { value: s, tag: 'SIDE_SQUARE_CONFUSE' }
              ]),
              hint: '方砖的面积是边长乘边长，不是边长乘四。',
              teach: [s + ' × ' + s + ' = ' + tileDm + '（平方分米）']
            },
            {
              id: 'count', tier: 0, type: 'number',
              prompt: '需要多少块？',
              answer: blocks,
              distractors: dedupeDistractors(blocks, [
                { value: Math.round(roomDm / (s * 4)), tag: 'TILE_SIZE_WRONG' },
                { value: Math.max(1, Math.round((l * w) / tileDm)), tag: 'TILE_UNIT_MISS' }
              ]),
              hint: '整个地面被切成一块块砖，看总面积里能装下几个砖的面积。',
              teach: [
                roomDm + ' ÷ ' + tileDm + ' = ' + blocks + '（块）'
              ]
            }
          ],
          facts: { kind: 'tile-count', s: s, roomDm: roomDm, expect: blocks }
        };
      }
    };
  }

  // ---- 第六单元 C：边长扩大几倍，面积扩大几倍 ----
  function familySideScaleArea(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var a = pickInt(rng, 3, 9);
        var k = pickInt(rng, 2, 4);
        var times = k * k;
        var now = a * a * times;
        // 错误选项要能和正确答案错开：a 或 k 恰好等于倍数时（a=k、a=k²）
        // 挪到别的错法上去，不能让两个选项撞成同一个数
        var wrongVals = [];
        [k, k + 1, a, a + k].forEach(function (v) {
          if (v !== times && v > 0 && wrongVals.indexOf(v) < 0) wrongVals.push(v);
        });
        return {
          stem: '一个正方形的边长是 ' + a + ' 厘米。把它的边长扩大到原来的 ' + k +
            ' 倍，面积是原来的几倍？现在的面积是多少平方厘米？',
          steps: [
            {
              id: 'times', tier: 1, type: 'choice',
              prompt: '边长扩大到原来的 ' + k + ' 倍，面积扩大到原来的几倍？',
              answer: times,
              options: shuffle(rng, [
                { value: times, label: times + ' 倍', tag: null },
                { value: wrongVals[0], label: wrongVals[0] + ' 倍', tag: 'SIDE_SCALE_LINEAR' },
                { value: wrongVals[1], label: wrongVals[1] + ' 倍', tag: 'SIDE_SCALE_LINEAR' }
              ]),
              hint: '面积要乘两次边长：两个边长都变大了，倍数就得乘两回。',
              teach: [
                '面积 = 边长 × 边长，两个边长都乘了 ' + k,
                '所以面积乘 ' + k + ' × ' + k + ' = ' + times + ' 倍'
              ]
            },
            {
              id: 'area', tier: 0, type: 'number',
              prompt: '现在的面积是多少平方厘米？',
              answer: now,
              distractors: dedupeDistractors(now, [
                { value: a * a * k, tag: 'SIDE_SCALE_LINEAR' },
                { value: (a * k) * 4, tag: 'AREA_PERIMETER' }
              ]),
              hint: '先算原来的面积，再按上面的倍数放大。',
              teach: [
                '原来：' + a + ' × ' + a + ' = ' + (a * a) + '（平方厘米）',
                '现在：' + (a * a) + ' × ' + times + ' = ' + now + '（平方厘米）'
              ]
            }
          ],
          facts: { kind: 'side-scale-area', a: a, k: k, expect: now }
        };
      }
    };
  }

  // ---- 第六单元 D：填合适的面积单位 ----
  function familyAreaUnitPick(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var scenes = [
          { what: '一间教室的面积大约是', n: 60, idx: 1 },
          { what: '操场的面积大约是', n: 3600, idx: 1 },
          { what: '一张课桌面的面积大约是', n: 24, idx: 2 },
          { what: '数学书封面的面积大约是', n: 3, idx: 2 },
          { what: '一枚邮票的面积大约是', n: 6, idx: 3 }
        ];
        var sc = scenes[pickInt(rng, 0, scenes.length - 1)];
        return {
          stem: sc.what + ' ' + sc.n + '（　　）。',
          steps: [
            {
              id: 'rate', tier: 1, type: 'number',
              prompt: '1 平方米 = （　　）平方分米。',
              answer: 100,
              distractors: dedupeDistractors(100, [
                { value: 10, tag: 'AREA_UNIT_RATE' },
                { value: 1000, tag: 'AREA_UNIT_RATE' }
              ]),
              hint: '一米是一分米乘一分米那样排出来的：一排十个，排十排。',
              teach: ['相邻两个面积单位之间的进率是一百，不是十。']
            },
            {
              id: 'pick', tier: 0, type: 'choice',
              prompt: '括号里应该填哪个面积单位？',
              answer: sc.idx,
              options: shuffle(rng, [
                { value: 1, label: '平方米', tag: sc.idx === 1 ? null : 'UNIT_CHOICE_WRONG' },
                { value: 2, label: '平方分米', tag: sc.idx === 2 ? null : 'UNIT_CHOICE_WRONG' },
                { value: 3, label: '平方厘米', tag: sc.idx === 3 ? null : 'UNIT_CHOICE_WRONG' }
              ]),
              hint: '先想这个东西有多大：能站人、能放桌子，还是只有指甲盖那么大。',
              teach: [
                '平方米用来量房间、操场这样的大面；平方分米量桌面、书本；平方厘米量邮票、指甲盖。',
                sc.what + ' ' + sc.n + '，所以填' + (sc.idx === 1 ? '平方米' : sc.idx === 2 ? '平方分米' : '平方厘米')
              ]
            }
          ],
          facts: { kind: 'area-unit-pick', n: sc.n, idx: sc.idx, expect: sc.idx }
        };
      }
    };
  }

  // ---- 第六单元 E：粉刷墙面，扣掉门窗 ----
  function familyPaintWall(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var l = pickInt(rng, 6, 10);
        var h = pickInt(rng, 3, 4);
        var win = pickInt(rng, 1, 3);
        var door = pickInt(rng, 1, 2);
        var wall = l * h;
        var holes = win + door;
        var ans = wall - holes;
        return {
          stem: '一面墙长 ' + l + ' 米、高 ' + h + ' 米，墙上有一扇 ' + win +
            ' 平方米的窗户和一扇 ' + door + ' 平方米的门。要粉刷的面积是多少平方米？',
          steps: [
            {
              id: 'wall', tier: 1, type: 'number',
              prompt: '这面墙的面积是多少平方米？',
              answer: wall,
              distractors: dedupeDistractors(wall, [
                { value: (l + h) * 2, tag: 'AREA_PERIMETER' },
                { value: l + h, tag: 'AREA_PERIMETER' }
              ]),
              hint: '墙面是长方形，面积是长乘高。',
              teach: [l + ' × ' + h + ' = ' + wall + '（平方米）']
            },
            {
              id: 'holes', tier: 1, type: 'number',
              prompt: '窗户和门一共占多少平方米？',
              answer: holes,
              distractors: dedupeDistractors(holes, [
                { value: win, tag: 'CLASS_MISS' },
                { value: win * door, tag: 'CLASS_MIX' }
              ]),
              hint: '门窗都不刷，先把它们加起来。',
              teach: [win + ' + ' + door + ' = ' + holes + '（平方米）']
            },
            {
              id: 'paint', tier: 0, type: 'number',
              prompt: '要粉刷的面积是多少平方米？',
              answer: ans,
              distractors: dedupeDistractors(ans, [
                { value: wall, tag: 'EXTRA_INFO_USED' },
                { value: wall + holes, tag: 'ADD_NOT_SUB' }
              ]),
              hint: '门窗那块不用刷，要从墙面里减掉。',
              teach: [
                '墙的面积 ' + wall + '，门窗 ' + holes,
                wall + ' - ' + holes + ' = ' + ans + '（平方米）'
              ]
            }
          ],
          facts: { kind: 'paint-wall', wall: wall, holes: holes, expect: ans }
        };
      }
    };
  }

  // ---- 第七单元 A：一次问两件事（合计 + 相差）----
  function familyChartTwoAsk(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var pool = {};
        var vals = [];
        while (vals.length < 4) {
          var v = pickInt(rng, 8, 30);
          if (pool[v]) continue;
          pool[v] = 1;
          vals.push(v);
        }
        var names = ['一组', '二组', '三组', '四组'];
        var sum = vals.reduce(function (a, b) { return a + b; }, 0);
        var mx = Math.max.apply(null, vals);
        var mn = Math.min.apply(null, vals);
        var gap = mx - mn;
        var desc = vals.map(function (v, i) { return names[i] + ' ' + v + ' 棵'; }).join('、');
        return {
          stem: '四个小组植树的棵数分别是：' + desc + '。四个组一共植树多少棵？植得最多的比最少的多多少棵？',
          steps: [
            {
              id: 'sum', tier: 1, type: 'number',
              prompt: '四个组一共植树多少棵？',
              answer: sum,
              distractors: dedupeDistractors(sum, [
                { value: mx * 4, tag: 'SUM_WRONG' },
                { value: mx + mn, tag: 'COMPARE_WRONG' }
              ]),
              hint: '求一共，四个数都要加进去，一个也别漏。',
              teach: [vals.join(' + ') + ' = ' + sum + '（棵）']
            },
            {
              id: 'gap', tier: 0, type: 'number',
              prompt: '植得最多的比最少的多多少棵？',
              answer: gap,
              distractors: dedupeDistractors(gap, [
                { value: mx + mn, tag: 'COMPARE_WRONG' },
                { value: sum, tag: 'COPY_GIVEN' }
              ]),
              hint: '先找出最大的那个数和最小的那个数，再相减。',
              teach: [
                '最多 ' + mx + ' 棵，最少 ' + mn + ' 棵',
                mx + ' - ' + mn + ' = ' + gap + '（棵）'
              ]
            }
          ],
          facts: { kind: 'chart-two-ask', sum: sum, max: mx, min: mn, expect: gap }
        };
      }
    };
  }

  // ---- 第七单元 B：纵轴一格代表几才合适 ----
  function familyChartCellSize(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var bases = [20, 30, 40, 50];
        var base = bases[pickInt(rng, 0, bases.length - 1)];
        var units = shuffle(rng, [3, 4, 5, 6, 7, 8]).slice(0, 4);
        var vals = units.map(function (u) { return u * base; });
        var mx = Math.max.apply(null, vals);
        var desc = vals.map(function (v) { return v + ' 人'; }).join('、');
        var opts = [{ value: base, label: base + ' 人', tag: null }];
        [1, base * 10, base * 20].forEach(function (v) {
          if (v === base) return;
          opts.push({ value: v, label: v + ' 人', tag: v === 1 ? 'CELL_TOO_SMALL' : 'CELL_TOO_MANY' });
        });
        return {
          stem: '某校四个年级的人数分别是 ' + desc + '。用条形统计图表示这些数据，纵轴一格代表多少人比较合适？',
          steps: [
            {
              id: 'max', tier: 1, type: 'number',
              prompt: '这四个数里最大的是多少？',
              answer: mx,
              distractors: dedupeDistractors(mx, [
                { value: Math.min.apply(null, vals), tag: 'READ_VALUE_WRONG' },
                { value: mx - base, tag: 'READ_VALUE_WRONG' }
              ]),
              hint: '先扫一眼四个数，挑出最大的那个。',
              teach: ['四个数里最大的是 ' + mx]
            },
            {
              id: 'cell', tier: 0, type: 'choice',
              prompt: '纵轴一格代表多少人比较合适？',
              answer: base,
              options: shuffle(rng, opts),
              hint: '一格代表得太多，小的数就只剩半格看不出来；代表得太少，最大的数会冲出纸外。让它占满十来格正合适。',
              teach: [
                '最大的数是 ' + mx + '，一格代表 ' + base + ' 人时，它占 ' + (mx / base) + ' 格，画得下也看得清',
                '一格代表 1 人太少，画出来要 ' + mx + ' 格；代表 ' + (base * 10) + ' 人太多，小的数几乎看不见'
              ]
            }
          ],
          facts: { kind: 'chart-cell', base: base, max: mx, expect: base }
        };
      }
    };
  }

  // ---- 第四单元 补：三个数连乘（口算单元里唯一能"多想一步"的形态）----
  function familyThreeFactors(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        // 口算题不该出到六七位数：连乘的积收在十万以内，超了就整组重抽
        var a, b, c, aCore, bCore, aZeros;
        for (var guard = 0; guard < 500; guard++) {
          aCore = pickInt(rng, 2, 9);
          bCore = pickInt(rng, 2, 9);
          aZeros = rng() < 0.5 ? 1 : 2;
          a = aCore * Math.pow(10, aZeros);
          b = bCore * 10;
          c = pickInt(rng, 2, 9);
          if (a * b * c < 100000) break;
        }
        var mid = a * b;
        var ans = mid * c;
        return {
          stem: a + ' × ' + b + ' × ' + c + ' = ?',
          steps: [
            {
              id: 'pair', tier: 1, type: 'number',
              prompt: '先算前两个：' + a + ' × ' + b + ' = ?',
              answer: mid,
              distractors: dedupeDistractors(mid, [
                { value: a * b / 10, tag: 'ZERO_COUNT_LOW' },
                { value: a * b * 10, tag: 'ZERO_COUNT_HIGH' }
              ]),
              hint: '两个因数末尾都有 0，先算前面的有效部分，再把 0 补回去。',
              teach: [aCore + ' × ' + bCore + ' = ' + (aCore * bCore) + '，补上 ' + (aZeros + 1) + ' 个 0，得 ' + mid]
            },
            {
              id: 'final', tier: 0, type: 'number',
              prompt: '再乘第三个：' + mid + ' × ' + c + ' = ?',
              answer: ans,
              distractors: dedupeDistractors(ans, [
                { value: mid + c, tag: 'SUM_WRONG' },
                { value: mid * 10, tag: 'ZERO_COUNT_HIGH' }
              ]),
              hint: '前两个的得数再去乘第三个数，别把加号当乘号。',
              teach: [mid + ' × ' + c + ' = ' + ans]
            }
          ],
          facts: { kind: 'three-factors', a: a, b: b, c: c, expect: ans }
        };
      }
    };
  }

  // ---- 第二单元 补：钝角减直角，得到什么角（分类的推理题）----
  function familyAngleReason(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var which = rng() < 0.5;
        // 两种问法答案不同：钝角 - 直角 = 锐角；直角 + 锐角 = 钝角。
        // 都用"先想清楚范围、再判类别"这一条推理，不是背结论。
        var kind = which ? 1 : 2;
        return {
          stem: which
            ? '一个钝角减去 90°，得到的是什么角？'
            : '90° 加上一个锐角，得到的是什么角？',
          steps: [
            {
              id: 'range', tier: 1, type: 'choice',
              prompt: '钝角的大小在什么范围里？',
              answer: 1,
              options: shuffle(rng, [
                { value: 1, label: '比直角大、比平角小', tag: null },
                { value: 2, label: '比平角还大', tag: 'FLAT_AS_OBTUSE' },
                { value: 3, label: '比直角还小', tag: 'TYPE_REVERSE' }
              ]),
              hint: '钝角是"张得比直角开、又还没摊平"的那个范围。',
              teach: ['钝角大于 90°、小于 180°。']
            },
            {
              id: 'final', tier: 0, type: 'choice',
              prompt: which ? '得到的是什么角？' : '得到的是什么角？',
              answer: which ? 1 : 3,
              options: shuffle(rng, [
                { value: 1, label: '锐角', tag: which ? null : 'TYPE_REVERSE' },
                { value: 2, label: '直角', tag: 'RIGHT_CONFUSE' },
                { value: 3, label: '钝角', tag: which ? 'TYPE_REVERSE' : null }
              ]),
              hint: which
                ? '钝角本来就比直角只多出一点点，把直角那份拿走，剩下的比直角小。'
                : '直角已经占掉一大半了，再加上一点，就比直角大、又还没摊平。',
              teach: which
                ? ['钝角在 90°~180° 之间，减去 90° 后不到 90°，所以是锐角。']
                : ['锐角不到 90°，直角 90°，加起来在 90°~180° 之间，所以是钝角。']
            }
          ],
          facts: { kind: 'angle-reason', mode: kind, expect: which ? 1 : 3 }
        };
      }
    };
  }

  // ---- 第四单元 补：先凑整再连乘（口算里的简算）----
  function familyPairProduct(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var pairs = [[25, 4], [4, 25], [20, 5], [5, 20], [50, 2], [2, 50]];
        var p = pairs[pickInt(rng, 0, pairs.length - 1)];
        var tail = pickInt(rng, 2, 9) * 10;
        var pair = p[0] * p[1];
        var ans = pair * tail;
        return {
          stem: p[0] + ' × ' + p[1] + ' × ' + tail + ' = ?',
          steps: [
            {
              id: 'pair', tier: 1, type: 'number',
              prompt: '先把能凑整的两个乘起来：' + p[0] + ' × ' + p[1] + ' = ?',
              answer: pair,
              distractors: dedupeDistractors(pair, [
                { value: p[0] + p[1], tag: 'SUM_WRONG' },
                { value: pair / 10, tag: 'ZERO_COUNT_LOW' }
              ]),
              hint: '这两个数是一对：乘起来正好是整十或整百，先把它算出来。',
              teach: [p[0] + ' × ' + p[1] + ' = ' + pair]
            },
            {
              id: 'final', tier: 0, type: 'number',
              prompt: '再乘最后一个：' + pair + ' × ' + tail + ' = ?',
              answer: ans,
              distractors: dedupeDistractors(ans, [
                { value: pair * 10, tag: 'ZERO_COUNT_LOW' },
                { value: pair + tail, tag: 'SUM_WRONG' }
              ]),
              hint: '整百数再乘整十数，先算有效部分，再把 0 补回来。',
              teach: [
                pair + ' × ' + (tail / 10) + ' = ' + (pair * tail / 10),
                '再补一个 0，得 ' + ans
              ]
            }
          ],
          facts: { kind: 'pair-product', a: p[0], b: p[1], tail: tail, expect: ans }
        };
      }
    };
  }

  // ---- 第二单元 补：几个直角拼起来是什么角 ----
  function familyAngleCompose(spec) {
    return {
      id: spec.id, kp: spec.kp, difficulty: spec.difficulty,
      shape: spec.shape, method: spec.method,
      gen: function (rng) {
        var n = rng() < 0.5 ? 2 : 4;
        var deg = n * 90;
        var name = deg === 180 ? '平角' : '周角';
        var idx = deg === 180 ? 3 : 4;
        return {
          stem: '把 ' + n + ' 个直角拼在一起，得到的是什么角？',
          steps: [
            {
              id: 'one', tier: 1, type: 'number',
              prompt: '一个直角是多少度？',
              answer: 90,
              distractors: dedupeDistractors(90, [
                { value: 180, tag: 'WHOLE_ANGLE_WRONG' },
                { value: 45, tag: 'RIGHT_CONFUSE' }
              ]),
              hint: '三角尺上那个方方正正的角。',
              teach: ['直角是 90°。']
            },
            {
              id: 'sum', tier: 1, type: 'number',
              prompt: n + ' 个直角合起来是多少度？',
              answer: deg,
              distractors: dedupeDistractors(deg, [
                { value: n * 45, tag: 'RIGHT_CONFUSE' },
                { value: deg / 2, tag: 'WHOLE_ANGLE_WRONG' }
              ]),
              hint: '几个直角就是几个 90° 相加。',
              teach: [n + ' × 90° = ' + deg + '°']
            },
            {
              id: 'kind', tier: 0, type: 'choice',
              prompt: deg + '° 的角是什么角？',
              answer: idx,
              options: shuffle(rng, [
                { value: 1, label: '锐角', tag: 'TYPE_REVERSE' },
                { value: 2, label: '直角', tag: 'RIGHT_CONFUSE' },
                { value: 3, label: '平角', tag: deg === 180 ? null : 'ROUND_FLAT_MIX' },
                { value: 4, label: '周角', tag: deg === 360 ? null : 'ROUND_MISUSE' }
              ]),
              hint: '两个直角摊成一条直线，四个直角刚好转一整圈。',
              teach: [
                deg + '° 是' + name,
                '两个直角是平角，四个直角是周角'
              ]
            }
          ],
          facts: { kind: 'angle-compose', n: n, deg: deg, expect: idx }
        };
      }
    };
  }

  var SPECS = [
    // ---- 04-01 整十整百数相乘的口算（低难度，主要用来做热身）----
    {
      family: familyBothZeros, id: 'T-0401-A', kp: 'M4A-04-01', difficulty: 0.26,
      shape: '两整十数相乘', method: 'M-COUNT-ZERO',
      aCore: function (rng) { return pickInt(rng, 2, 9); },
      bCore: function (rng) { return pickInt(rng, 2, 9); },
      aZeros: 1, bZeros: 1
    },
    {
      family: familyBothZeros, id: 'T-0401-B', kp: 'M4A-04-01', difficulty: 0.40,
      shape: '整百 × 整十', method: 'M-COUNT-ZERO',
      aCore: function (rng) { return pickInt(rng, 2, 9); },
      bCore: function (rng) { return pickInt(rng, 2, 9); },
      aZeros: 2, bZeros: 1
    },

    // ---- 04-04 因数末尾有 0 的乘法（本期主战场）----
    {
      family: familyBothZeros, id: 'T-0404-A', kp: 'M4A-04-04', difficulty: 0.42,
      shape: '整百 × 整十', method: 'M-COUNT-ZERO',
      aCore: function (rng) { return pickInt(rng, 2, 9); },
      bCore: function (rng) { return pickInt(rng, 3, 9); },
      aZeros: 2, bZeros: 1
    },
    {
      family: familyBothZeros, id: 'T-0404-B', kp: 'M4A-04-04', difficulty: 0.52,
      shape: '三位数（末尾 0）× 整十', method: 'M-COUNT-ZERO',
      aCore: function (rng) { return pickCore(rng, 12, 48); },
      bCore: function (rng) { return pickInt(rng, 2, 9); },
      aZeros: 1, bZeros: 1
    },
    {
      family: familyMultiplierZeros, id: 'T-0404-C', kp: 'M4A-04-04', difficulty: 0.58,
      shape: '三位数 × 整十（只有乘数有 0）', method: 'M-COUNT-ZERO',
      aCore: function (rng) { return pickCore(rng, 112, 489); }
    },
    {
      // ★ 全组唯一一个需要「拆开看」的题型：乘数末尾没有 0，补 0 那招用不上
      family: familyMultiplicandZeros, id: 'T-0404-D', kp: 'M4A-04-04', difficulty: 0.62,
      shape: '末尾有 0 的三位数 × 两位数（要拆两部分）', method: 'M-SPLIT',
      aCore: function (rng) { return pickCore(rng, 12, 48); }
    },
    {
      // 反问型：不问积，问积的末尾有几个 0。有效部分自己带 0 的坑就埋在这里。
      family: familyZeroCountAsk, id: 'T-0404-F', kp: 'M4A-04-04', difficulty: 0.68,
      shape: '反问积的末尾有几个 0（不列竖式）', method: 'M-COUNT-ZERO'
    },

    // ---- 04-06 乘法估算 ----
    {
      family: familyEstimate, id: 'T-0406-A', kp: 'M4A-04-06', difficulty: 0.50,
      shape: '两位数 × 两位数的估算', method: 'M-ESTIMATE'
    },
    {
      family: familyEstimate, id: 'T-0406-B', kp: 'M4A-04-06', difficulty: 0.60,
      shape: '三位数 × 两位数的估算', method: 'M-ESTIMATE',
      aDigits: 3
    },

    // ---- 01-03 万以上数的读法（课本 P4，选择题型）----
    // 生成"含 0 的万以上数"，让读法的关键（0 读不读）成为考点。
    // 三档从易到难：万级（8 位以内）→ 亿级（9 位以上）→ 含多个 0 的难数。
    {
      family: familyReadNumber, id: 'T-0103-A', kp: 'M4A-01-03', difficulty: 0.42,
      shape: '万级数的读法（含 0）', method: 'M-READ-NUMBER',
      makeNumber: function (rng) {
        // 六位到八位，中间或末尾带 0
        var core = pickInt(rng, 100, 999);
        var tail = pickInt(rng, 0, 999); // 可能带 0
        var n = core * 1000 + (tail % 1000);
        // 保证至少含一个 0
        if (String(n).indexOf('0') < 0) n = core * 1000 + 50;
        return n;
      }
    },
    {
      family: familyReadNumber, id: 'T-0103-B', kp: 'M4A-01-03', difficulty: 0.55,
      shape: '亿级数的读法（含 0）', method: 'M-READ-NUMBER',
      makeNumber: function (rng) {
        var core = pickInt(rng, 10, 99);           // 亿级
        var mid = pickInt(rng, 0, 9999);           // 万级（可能带 0）
        var tail = pickInt(rng, 0, 9999);          // 个级
        var n = core * 100000000 + mid * 10000 + tail;
        if (String(n).indexOf('0') < 0) n = core * 100000000 + 50000 + tail;
        return n;
      }
    },
    {
      family: familyReadNumber, id: 'T-0103-C', kp: 'M4A-01-03', difficulty: 0.66,
      shape: '多个连续 0 的读法（跨级 0）', method: 'M-READ-NUMBER',
      makeNumber: function (rng) {
        // 刻意造"跨级连续 0"，这是教案点名的最大易错点
        var core = pickInt(rng, 1, 9) * 100000000;   // 亿级，只有一位
        var tail = pickInt(rng, 1000, 9999);         // 个级非零，中间万级全 0
        return core + tail;                          // 如 300005678 -> 三亿零五千...
      }
    },
    {
      family: familyReadZeroCount, id: 'T-0103-D', kp: 'M4A-01-03', difficulty: 0.60,
      shape: '读作要读几个零', method: 'M-READ-NUMBER',
      makeNumber: function (rng) {
        // 必须造出"至少读一个零"的数，否则答案会是 0（不是正整数，且干扰项会乱）。
        // 做法：万级是一个"末尾/中间带 0"的数，个级非零，保证中间有零可读。
        // 例：405 万 0000 + 6789 = 4056789 -> 四百零五万六千七百八十九（读 1 个零）。
        var hi = pickInt(rng, 10, 99);
        // 让万级中间带 0：十位是 0，个位非 0（如 40X 或 50X，X 非 0）
        var midZero = hi * 10 + pickInt(rng, 1, 9); // 如 405 -> 万级是 0405? 不对
        // 更直接：构造"万级 = 几百零几"或"几百零几万"。
        var w = pickInt(rng, 1, 9) * 100 + pickInt(rng, 1, 9); // 如 405，中间十位是 0
        var tail = pickInt(rng, 1000, 9999);                    // 个级非零
        return w * 10000 + tail;                                // 4056789
      }
    },

    // ---- 01-05 改写（以万、亿为单位）----
    {
      family: familyRewrite, id: 'T-0105-A', kp: 'M4A-01-05', difficulty: 0.35,
      shape: '整万数改写成"万"', method: 'M-CHANGE-UNIT',
      unitName: '万', dropZeros: 4, kMin: 12, kMax: 98
    },
    {
      family: familyRewrite, id: 'T-0105-B', kp: 'M4A-01-05', difficulty: 0.45,
      shape: '整亿数改写成"亿"', method: 'M-CHANGE-UNIT',
      unitName: '亿', dropZeros: 8, kMin: 12, kMax: 98
    },

    // ---- 01-06 求近似数（四舍五入、省略尾数）----
    {
      family: familyRound, id: 'T-0106-A', kp: 'M4A-01-06', difficulty: 0.55,
      shape: '省略万位后面的尾数', method: 'M-LOOK-NEXT',
      unitName: '万', unitPow: 10000, lookName: '千位', nextName: '百位', wMin: 10, wMax: 99
    },
    {
      family: familyRound, id: 'T-0106-B', kp: 'M4A-01-06', difficulty: 0.62,
      shape: '省略亿位后面的尾数', method: 'M-LOOK-NEXT',
      unitName: '亿', unitPow: 100000000, lookName: '千万位', nextName: '百万位', wMin: 10, wMax: 99
    },

    // ---- 02-02 角的分类（课本 P32）----
    {
      family: familyAngleClassify, id: 'T-0202-A', kp: 'M4A-02-02', difficulty: 0.35,
      shape: '给度数判断角的类型', method: 'M-ANGLE-TYPE',
      // 度数池是刻意挑的：89 / 91 贴着直角，179 贴着平角，
      // 180 最常被当成钝角，360 是唯一一个周角
      pickDeg: function (rng) {
        var pool = [30, 45, 60, 89, 90, 91, 100, 120, 150, 179, 180, 360];
        return pool[pickInt(rng, 0, pool.length - 1)];
      }
    },
    {
      family: familyAngleClassify, id: 'T-0202-B', kp: 'M4A-02-02', difficulty: 0.40,
      shape: '看图判断角的类型', method: 'M-ANGLE-TYPE',
      figure: true,
      // 画得出来的才放进看图题（周角两条边重合，画出来看不出，不放在这里）
      pickDeg: function (rng) {
        var pool = [25, 40, 65, 80, 90, 100, 115, 140, 165, 180];
        return pool[pickInt(rng, 0, pool.length - 1)];
      }
    },
    {
      family: familyAngleEdge, id: 'T-0202-C', kp: 'M4A-02-02', difficulty: 0.30,
      shape: '角的大小与边的长短无关', method: 'M-ANGLE-TYPE'
    },

    // ---- 02-03 角的计算（课本 P34）----
    {
      family: familyAngleSplit, id: 'T-0203-A', kp: 'M4A-02-03', difficulty: 0.50,
      shape: '平角分成两个角', method: 'M-WHOLE-ANGLE',
      whole: 180, xMin: 20, xMax: 160
    },
    {
      family: familyAngleSplit, id: 'T-0203-B', kp: 'M4A-02-03', difficulty: 0.58,
      shape: '周角分成两个角', method: 'M-WHOLE-ANGLE',
      whole: 360, xMin: 40, xMax: 320
    },

    // ---- 02-04 角的大小关系与三角尺拼角（课本 P32 / P37）----
    {
      family: familyAngleRelation, id: 'T-0204-A', kp: 'M4A-02-04', difficulty: 0.45,
      shape: '周角 / 平角 / 直角的换算', method: 'M-WHOLE-ANGLE'
    },
    {
      family: familyTriangleMake, id: 'T-0204-B', kp: 'M4A-02-04', difficulty: 0.55,
      shape: '一副三角尺能拼出哪个角', method: 'M-WHOLE-ANGLE'
    },
    {
      // 探究题：第一次接触"三角尺拼角"时先做它（见 engine 的 intro 选題逻辑）
      family: familyTriangleExplore, id: 'T-0204-E', kp: 'M4A-02-04', difficulty: 0.40, intro: true,
      shape: '把一副三角尺能拼出的角一次找全', method: 'M-WHOLE-ANGLE'
    },

    // ==================================================================
    // 下面这批是补齐单元时加的。
    //
    // 同时它们也解决了另一件事：**同一个知识点有了不同难度的模板**。
    // 难度自适应（engine.js 的 difficultyShift）是靠"换模板"实现的，
    // 一个知识点只有两个模板、难度还挨着，升档降档就没东西可选 ——
    // 那一档自适应等于没做。所以扩容不是凑数，是自适应的前提。
    // ==================================================================

    // ---- 04-01 补足两个难度档（原来只有 2 个）----
    {
      family: familyBothZeros, id: 'T-0401-C', kp: 'M4A-04-01', difficulty: 0.34,
      shape: '整十 × 整百', method: 'M-COUNT-ZERO',
      aCore: function (rng) { return pickInt(rng, 2, 9); },
      bCore: function (rng) { return pickInt(rng, 2, 9); },
      aZeros: 1, bZeros: 2
    },
    {
      family: familyBothZeros, id: 'T-0401-D', kp: 'M4A-04-01', difficulty: 0.46,
      shape: '整百 × 整百', method: 'M-COUNT-ZERO',
      aCore: function (rng) { return pickInt(rng, 2, 9); },
      bCore: function (rng) { return pickInt(rng, 2, 9); },
      aZeros: 2, bZeros: 2
    },

    // ---- 04-03 因数中间有 0 的乘法（原来登记了没做）----
    {
      family: familyMiddleZero, id: 'T-0403-A', kp: 'M4A-04-03', difficulty: 0.56,
      shape: '三位数（中间是 0）× 两位数', method: 'M-SPLIT'
    },
    {
      family: familyMiddleZero, id: 'T-0403-B', kp: 'M4A-04-03', difficulty: 0.64,
      shape: '三位数（中间是 0）× 两位数（较大的乘数）', method: 'M-SPLIT'
    },

    // ---- 04-06 估算：补两个应用题形态（原来只有"直接估算"）----
    {
      family: familyEstimateApply, id: 'T-0406-C', kp: 'M4A-04-06', difficulty: 0.45,
      // 两个数都从 30 起：14 凑成 10 要丢掉近三成，两个数一起凑偏得更多，
      // 那估算值就失去"用来检验精算"的意义了。
      shape: '估算应用题（整十数凑整）', method: 'M-ESTIMATE',
      a: function (rng) { return pickEstimateNum(rng, 30, 90); },
      b: function (rng) { return pickEstimateNum(rng, 30, 49); }
    },
    {
      family: familyEstimateApply, id: 'T-0406-D', kp: 'M4A-04-06', difficulty: 0.58,
      shape: '估算应用题（三位数 × 两位数）', method: 'M-ESTIMATE',
      a: function (rng) { return pickEstimateNum(rng, 100, 480); },
      b: function (rng) { return pickEstimateNum(rng, 30, 49); }
    },

    // ---- 01-05 改写：补两个难度档 ----
    {
      family: familyRewrite, id: 'T-0105-C', kp: 'M4A-01-05', difficulty: 0.50,
      shape: '整万数改写成"万"（万位是三位数）', method: 'M-CHANGE-UNIT',
      unitName: '万', dropZeros: 4, kMin: 100, kMax: 999
    },
    {
      family: familyRewrite, id: 'T-0105-D', kp: 'M4A-01-05', difficulty: 0.58,
      shape: '整亿数改写成"亿"（亿位是三位数）', method: 'M-CHANGE-UNIT',
      unitName: '亿', dropZeros: 8, kMin: 100, kMax: 999
    },

    // ---- 01-06 近似数：补两个难度档 ----
    {
      family: familyRound, id: 'T-0106-C', kp: 'M4A-01-06', difficulty: 0.60,
      shape: '省略万位后面的尾数（万位是三位数）', method: 'M-LOOK-NEXT',
      unitName: '万', unitPow: 10000, lookName: '千位', nextName: '百位', wMin: 100, wMax: 999
    },
    {
      family: familyRound, id: 'T-0106-D', kp: 'M4A-01-06', difficulty: 0.68,
      shape: '省略亿位后面的尾数（亿位是三位数）', method: 'M-LOOK-NEXT',
      unitName: '亿', unitPow: 100000000, lookName: '千万位', nextName: '百万位', wMin: 100, wMax: 999
    },

    // ---- 02-02 / 02-03 / 02-04 各补足到 4 个 ----
    {
      family: familyAngleClassify, id: 'T-0202-D', kp: 'M4A-02-02', difficulty: 0.46,
      shape: '看图判断角的类型（偏难的一批角）', method: 'M-ANGLE-TYPE',
      figure: true,
      pickDeg: function (rng) {
        var pool = [1, 15, 88, 92, 135, 175];
        return pool[pickInt(rng, 0, pool.length - 1)];
      }
    },
    {
      family: familyAngleSplit, id: 'T-0203-C', kp: 'M4A-02-03', difficulty: 0.42,
      shape: '直角分成两个角', method: 'M-WHOLE-ANGLE',
      whole: 90, xMin: 10, xMax: 80
    },
    {
      family: familyAngleSplit, id: 'T-0203-D', kp: 'M4A-02-03', difficulty: 0.62,
      shape: '周角分成两个角（跨度更大）', method: 'M-WHOLE-ANGLE',
      whole: 360, xMin: 100, xMax: 300
    },
    {
      // 陷阱：钟面上的动态角 —— 3:30 时针不在 3 上，直觉的 90° 恰好是错的。
      family: familyClockAngle, id: 'T-0203-G', kp: 'M4A-02-03', difficulty: 0.68,
      shape: '钟面上的夹角（时针自己也在走）', method: 'M-WHOLE-ANGLE'
    },
    {
      family: familyAngleRelation, id: 'T-0204-C', kp: 'M4A-02-04', difficulty: 0.50,
      shape: '周角 / 平角 / 直角的换算', method: 'M-WHOLE-ANGLE'
    },
    {
      family: familyTriangleMake, id: 'T-0204-D', kp: 'M4A-02-04', difficulty: 0.62,
      shape: '一副三角尺能拼出哪个角', method: 'M-WHOLE-ANGLE'
    },

    // ---- 03-01 第三单元 相交与平行 ----
    {
      family: familyPerpJudge, id: 'T-0301-A', kp: 'M4A-03-01', difficulty: 0.38,
      shape: '判断是否互相垂直', method: 'M-PERP'
    },
    {
      family: familyPerpJudge, id: 'T-0301-B', kp: 'M4A-03-01', difficulty: 0.44,
      shape: '判断是否互相垂直（易混的角）', method: 'M-PERP'
    },
    {
      family: familyParallelJudge, id: 'T-0301-C', kp: 'M4A-03-01', difficulty: 0.42,
      shape: '判断是否互相平行', method: 'M-PARALLEL'
    },
    {
      family: familyPerpDistance, id: 'T-0301-D', kp: 'M4A-03-01', difficulty: 0.55,
      shape: '点到直线的距离', method: 'M-PERP'
    },

    // ---- 05-01 第五单元 单价 × 数量 = 总价 ----
    {
      family: familyPriceQty, id: 'T-0501-A', kp: 'M4A-05-01', difficulty: 0.40,
      shape: '已知单价和数量求总价（口算）', method: 'M-QUANTITY',
      ask: 'total',
      price: function (rng) { return pickInt(rng, 2, 9); },
      qty: function (rng) { return pickInt(rng, 2, 9); }
    },
    {
      family: familyPriceQty, id: 'T-0501-B', kp: 'M4A-05-01', difficulty: 0.52,
      shape: '已知单价和数量求总价（笔算）', method: 'M-QUANTITY',
      ask: 'total',
      price: function (rng) { return pickCore(rng, 12, 48); },
      qty: function (rng) { return pickInt(rng, 3, 9); }
    },
    {
      family: familyPriceQty, id: 'T-0501-C', kp: 'M4A-05-01', difficulty: 0.50,
      shape: '已知总价和数量求单价', method: 'M-QUANTITY',
      ask: 'price',
      price: function (rng) { return pickInt(rng, 3, 9); },
      qty: function (rng) { return pickInt(rng, 4, 12); }
    },
    {
      family: familyPriceQty, id: 'T-0501-D', kp: 'M4A-05-01', difficulty: 0.55,
      shape: '已知总价和单价求数量', method: 'M-QUANTITY',
      ask: 'qty',
      price: function (rng) { return pickInt(rng, 4, 12); },
      qty: function (rng) { return pickInt(rng, 3, 9); }
    },
    {
      // 陷阱：题里塞了一组用不上的条件。难点在"挑量"，不在计算。
      family: familyExtraInfo, id: 'T-0501-F', kp: 'M4A-05-01', difficulty: 0.55,
      shape: '带多余条件的总价题（要自己挑量）', method: 'M-QUANTITY'
    },
    {
      // 陷阱：算完还要判断"够不够" —— 差一点点恰恰是不够。
      family: familyEnoughJudge, id: 'T-0501-G', kp: 'M4A-05-01', difficulty: 0.64,
      shape: '够不够的判断题（差一点也算不够）', method: 'M-QUANTITY'
    },
    {
      // 跨知识点综合：先用面积（06-01），再用单价×数量（05-01）。
      // 问的是钱不是面积 —— 两步之间有个"转折"。
      family: familyAreaThenPrice, id: 'T-0501-H', kp: 'M4A-05-01', difficulty: 0.70,
      shape: '先算一块的面积，再算总价（两步综合）', method: 'M-QUANTITY'
    },

    // ---- 05-02 第五单元 速度 × 时间 = 路程 ----
    // 难度原来是 0.45，正好卡在巩固档的门口 —— 分级上线后这个知识点就"没有基础题"了。
    // 它本来就是最直白的一种问法（速度和时间都给好了，直接乘），和 T-0501-A 同档。
    {
      family: familySpeedTime, id: 'T-0502-A', kp: 'M4A-05-02', difficulty: 0.40,
      shape: '已知速度和时间求路程', method: 'M-QUANTITY',
      ask: 'dist',
      speed: function (rng) { return pickInt(rng, 30, 90); },
      hours: function (rng) { return pickInt(rng, 2, 9); }
    },
    {
      family: familySpeedTime, id: 'T-0502-B', kp: 'M4A-05-02', difficulty: 0.52,
      shape: '已知路程和时间求速度', method: 'M-QUANTITY',
      ask: 'speed',
      speed: function (rng) { return pickInt(rng, 30, 90); },
      hours: function (rng) { return pickInt(rng, 2, 9); }
    },
    {
      family: familySpeedTime, id: 'T-0502-C', kp: 'M4A-05-02', difficulty: 0.55,
      shape: '已知路程和速度求时间', method: 'M-QUANTITY',
      ask: 'time',
      speed: function (rng) { return pickInt(rng, 30, 90); },
      hours: function (rng) { return pickInt(rng, 2, 9); }
    },
    {
      family: familySpeedTime, id: 'T-0502-D', kp: 'M4A-05-02', difficulty: 0.62,
      shape: '求路程（时间给的是分钟，要先换算）', method: 'M-QUANTITY',
      ask: 'dist', convert: true,
      speed: function (rng) { return pickInt(rng, 40, 90); },
      hours: function (rng) { return pickInt(rng, 2, 6); }
    },

    // ---- 06-01 第六单元 长方形面积 ----
    {
      family: familyRectArea, id: 'T-0601-A', kp: 'M4A-06-01', difficulty: 0.40,
      shape: '已知长和宽求面积（口算）', method: 'M-AREA-RECT',
      ask: 'area',
      long: function (rng) { return pickInt(rng, 3, 9); },
      wide: function (rng) { return pickInt(rng, 2, 9); }
    },
    {
      family: familyRectArea, id: 'T-0601-B', kp: 'M4A-06-01', difficulty: 0.52,
      shape: '已知长和宽求面积（笔算）', method: 'M-AREA-RECT',
      ask: 'area',
      long: function (rng) { return pickInt(rng, 12, 35); },
      wide: function (rng) { return pickCore(rng, 3, 9); }
    },
    {
      family: familyRectArea, id: 'T-0601-C', kp: 'M4A-06-01', difficulty: 0.58,
      shape: '已知面积和一条边求另一条边', method: 'M-AREA-RECT',
      ask: 'side',
      long: function (rng) { return pickInt(rng, 6, 18); },
      wide: function (rng) { return pickInt(rng, 3, 9); }
    },
    {
      // 面积算完还要乘"每平方米产多少" —— 面积这一课在真实题目里
      // 几乎都是这样用的，单独算一次长乘宽反而不常见。
      family: familyAreaRate, id: 'T-0601-D', kp: 'M4A-06-01', difficulty: 0.60,
      shape: '先求面积，再乘每平方米的产量', method: 'M-AREA-RECT',
      long: function (rng) { return pickInt(rng, 12, 35); },
      wide: function (rng) { return pickInt(rng, 6, 14); },
      rate: function (rng) { return pickInt(rng, 3, 9); }
    },
    {
      // 陷阱：长和宽单位不一样 —— 难点在"先换算"，不在乘法。
      family: familyAreaUnitMix, id: 'T-0601-E', kp: 'M4A-06-01', difficulty: 0.60,
      shape: '面积单位混排（要先换算再算）', method: 'M-AREA-RECT'
    },

    // ---- 06-02 第六单元 正方形面积 ----
    {
      family: familySquareArea, id: 'T-0602-A', kp: 'M4A-06-02', difficulty: 0.38,
      shape: '已知边长求正方形面积（口算）', method: 'M-AREA-RECT',
      side: function (rng) { return pickInt(rng, 2, 9); }
    },
    {
      family: familySquareArea, id: 'T-0602-B', kp: 'M4A-06-02', difficulty: 0.50,
      shape: '已知边长求正方形面积（笔算）', method: 'M-AREA-RECT',
      side: function (rng) { return pickInt(rng, 10, 25); }
    },
    {
      // 周长 → 边长 → 面积，两步。四上这两个知识点本来就是分开学的，
      // 接起来用一次才算真会（也顺带补上"周长和面积分不清"这个老坑）。
      family: familySquareFromPerimeter, id: 'T-0602-C', kp: 'M4A-06-02', difficulty: 0.58,
      shape: '已知周长求正方形面积', method: 'M-AREA-RECT',
      side: function (rng) { return pickInt(rng, 4, 20); }
    },

    // ---- 06-04 第六单元 面积单位换算 ----
    {
      family: familyAreaUnit, id: 'T-0604-A', kp: 'M4A-06-04', difficulty: 0.48,
      shape: '平方米 → 平方分米', method: 'M-UNIT-100',
      from: '平方米', to: '平方分米', rate: 100, reverse: false, kMin: 2, kMax: 9
    },
    {
      family: familyAreaUnit, id: 'T-0604-B', kp: 'M4A-06-04', difficulty: 0.52,
      shape: '平方分米 → 平方厘米', method: 'M-UNIT-100',
      from: '平方分米', to: '平方厘米', rate: 100, reverse: false, kMin: 2, kMax: 9
    },
    {
      family: familyAreaUnit, id: 'T-0604-C', kp: 'M4A-06-04', difficulty: 0.60,
      shape: '平方分米 → 平方米（反过来）', method: 'M-UNIT-100',
      from: '平方米', to: '平方分米', rate: 100, reverse: true, kMin: 2, kMax: 9
    },
    {
      family: familyAreaUnit, id: 'T-0604-D', kp: 'M4A-06-04', difficulty: 0.66,
      shape: '平方米 → 平方厘米（跨一级）', method: 'M-UNIT-100',
      from: '平方米', to: '平方厘米', rate: 10000, reverse: false, kMin: 2, kMax: 9
    },

    // ---- 07-01 第七单元 条形统计图 ----
    {
      family: familyBarChart, id: 'T-0701-A', kp: 'M4A-07-01', difficulty: 0.42,
      shape: '读条形图：某一项是多少', method: 'M-READ-CHART',
      ask: 'value', itemCount: 4, cellsMin: 1, cellsMax: 8,
      unitPerCell: function (rng) { return pickInt(rng, 1, 2); }
    },
    {
      family: familyBarChart, id: 'T-0701-B', kp: 'M4A-07-01', difficulty: 0.46,
      shape: '读条形图：哪一种最多', method: 'M-READ-CHART',
      ask: 'max', itemCount: 4, cellsMin: 1, cellsMax: 8,
      unitPerCell: function (rng) { return pickInt(rng, 2, 5); }
    },
    {
      family: familyBarChart, id: 'T-0701-C', kp: 'M4A-07-01', difficulty: 0.56,
      shape: '读条形图：最多的比最少的多多少', method: 'M-READ-CHART',
      ask: 'diff', itemCount: 5, cellsMin: 1, cellsMax: 9,
      unitPerCell: function (rng) { return pickInt(rng, 2, 5); }
    },
    {
      family: familyBarChart, id: 'T-0701-D', kp: 'M4A-07-01', difficulty: 0.62,
      shape: '读条形图：一共多少个', method: 'M-READ-CHART',
      ask: 'sum', itemCount: 4, cellsMin: 1, cellsMax: 8,
      unitPerCell: function (rng) { return pickInt(rng, 2, 5); }
    },

    /* ------------------------------------------------------------------
       下面是这一轮按教案补的三块内容。难度值不是随手定的，是照着
       Knowledge.TIERS 的档位反着给的：
         ≤ 0.42 基础（人人都能出到）/ 0.42~0.56 巩固（掌握度 0.45 解锁）/ >0.56 挑战（0.70 解锁）
       这样"夯实基础"是默认状态，难题要靠练出来才见得到。
       ------------------------------------------------------------------ */

    // ---- 04-05 积的变化规律（教材 P52 例1 + 课堂活动）----
    // 基础档先只做"一个乘数变"（三下的旧知），巩固档才上"两个都乘"，
    // 挑战档给"从右往左看"（都除以）和"一乘一除积不变" —— 教案里这两条正是拉开层次的地方。
    {
      family: familyProductRule, id: 'T-0405-A', kp: 'M4A-04-05', difficulty: 0.38,
      shape: '一个乘数乘几，积跟着乘几', method: 'M-PATTERN-SCALE',
      mode: 'single',
      k: function (rng) { return pickInt(rng, 2, 5); },
      aCore: function (rng) { return pickInt(rng, 2, 9); },
      bCore: function (rng) { return pickInt(rng, 2, 9); }
    },
    {
      family: familyProductRule, id: 'T-0405-B', kp: 'M4A-04-05', difficulty: 0.50,
      shape: '两个乘数都乘几，积乘几×几', method: 'M-PATTERN-SCALE',
      mode: 'both-up',
      k: function (rng) { return pickInt(rng, 2, 3); },
      aCore: function (rng) { return pickInt(rng, 2, 12); },
      bCore: function (rng) { return pickInt(rng, 2, 12); }
    },
    {
      family: familyProductRule, id: 'T-0405-C', kp: 'M4A-04-05', difficulty: 0.60,
      shape: '从右往左看：两个乘数都除以几', method: 'M-PATTERN-SCALE',
      mode: 'both-down',
      k: function (rng) { return pickInt(rng, 2, 5); },
      aCore: function (rng) { return pickInt(rng, 2, 9); },
      bCore: function (rng) { return pickInt(rng, 2, 9); }
    },
    {
      family: familyProductRule, id: 'T-0405-D', kp: 'M4A-04-05', difficulty: 0.66,
      shape: '一乘一除，积不变（课堂活动）', method: 'M-PATTERN-SCALE',
      mode: 'invariant',
      k: function (rng) { return pickInt(rng, 2, 4); },
      aCore: function (rng) { return pickInt(rng, 2, 12); },
      bCore: function (rng) { return pickInt(rng, 2, 12); }
    },

    // ---- 05-03 归一与归总（教材 P64 解决问题；教案：先求单一量 / 先求总量两种思路）----
    {
      family: familyUnitRate, id: 'T-0503-A', kp: 'M4A-05-03', difficulty: 0.40,
      shape: '归一：先求一个多少元', method: 'M-UNIT-RATE',
      mode: 'unit',
      given: function (rng) { return pickInt(rng, 3, 6); },
      per: function (rng) { return pickInt(rng, 6, 15); }
    },
    {
      family: familyUnitRate, id: 'T-0503-B', kp: 'M4A-05-03', difficulty: 0.52,
      shape: '归总：总数不变，每份数变了', method: 'M-UNIT-RATE',
      mode: 'total',
      q: function (rng) { return pickInt(rng, 8, 18); },
      rooms: function (rng) { return pickInt(rng, 4, 9); }
    },
    {
      // 双归一：台数和小时数两层都要除掉。归一这一课原来只有"除一次"的形态，
      // 连着几场都是同一道除法，孩子当然觉得题型少。
      family: familyUnitDouble, id: 'T-0503-D', kp: 'M4A-05-03', difficulty: 0.66,
      shape: '双归一：几台机器几小时，求 1 台 1 小时', method: 'M-UNIT-RATE',
      machines: function (rng) { return pickInt(rng, 2, 6); },
      hours: function (rng) { return pickInt(rng, 2, 6); },
      per: function (rng) { return pickInt(rng, 10, 40); }
    },
    {
      family: familyUnitRate, id: 'T-0503-C', kp: 'M4A-05-03', difficulty: 0.62,
      shape: '归一之后还要算找回多少钱', method: 'M-UNIT-RATE',
      mode: 'change',
      given: function (rng) { return pickInt(rng, 3, 5); },
      per: function (rng) { return pickInt(rng, 18, 45); },
      // 付的钱取整到 50 元，比要付的多一点 —— 和真实购物对得上
      pay: function (cost) { return Math.ceil((cost + 20) / 50) * 50; }
    },

    // ---- 01-06 近似数反推最大 / 最小（试卷里的 ★ 题，纯挑战档）----
    {
      family: familyRoundExtreme, id: 'T-0106-F', kp: 'M4A-01-06', difficulty: 0.60,
      shape: '约是 35 万，这个数最大是多少', method: 'M-LOOK-NEXT',
      ask: 'max', wMin: 12, wMax: 60
    },
    {
      family: familyRoundExtreme, id: 'T-0106-G', kp: 'M4A-01-06', difficulty: 0.68,
      shape: '约是 35 万，这个数最小是多少', method: 'M-LOOK-NEXT',
      ask: 'min', wMin: 12, wMax: 60
    },

    /* 下面两条是"每个知识点都得有一道和课本例题一样的基础题"补出来的。
       分级上线后才暴露出来：这几个知识点原来最浅的一档就在 0.45~0.56，
       于是掌握度低的孩子一进场，池子里没有一道基础题 —— 门是关着的。
       （同样原因的第三个修正是把 T-0502-A 从 0.45 降回 0.40，写在那条自己旁边。） */
    {
      // 关键位刻意避开 4 和 5：离进位门槛远，第一步先站住"舍/进"这件事本身
      family: familyRound, id: 'T-0106-E', kp: 'M4A-01-06', difficulty: 0.40,
      shape: '省略万位后面的尾数（关键位不挨着 5）', method: 'M-LOOK-NEXT',
      unitName: '万', unitPow: 10000, lookName: '千位', nextName: '百位',
      wMin: 10, wMax: 99,
      digit: function (rng) { return [1, 2, 3, 7, 8, 9][pickInt(rng, 0, 5)]; }
    },
    {
      // 就是背进率那一步：1 平方米 = 100 平方分米，先别急着乘多位数
      family: familyAreaUnit, id: 'T-0604-E', kp: 'M4A-06-04', difficulty: 0.38,
      shape: '1 平方米 = 多少平方分米', method: 'M-UNIT-100',
      from: '平方米', to: '平方分米', rate: 100, reverse: false, kMin: 1, kMax: 2
    },

    /* ------------------------------------------------------------------
       下面这批补的是上面那条注释里剩下的三个口子（估算 0.45 / 中间有 0 0.56 /
       角的关系 0.45 —— 那三个知识点当时一进场就没有基础题），
       外加教案点名的"改写 vs 求近似数"符号辨析。

       前三条都是**降低一档的形态**，不是把原来的题改简单：
       估算先只凑整一个数，中间有 0 先把乘数退成一位数，角的关系先固定一对不换。
       ------------------------------------------------------------------ */
    {
      family: familyEstimateOneDigit, id: 'T-0406-E', kp: 'M4A-04-06', difficulty: 0.38,
      shape: '两位数 × 一位数的估算（只凑整一个数）', method: 'M-ESTIMATE'
    },
    {
      family: familyMiddleZeroEasy, id: 'T-0403-C', kp: 'M4A-04-03', difficulty: 0.36,
      shape: '三位数（中间是 0）× 一位数', method: 'M-EACH-DIGIT'
    },
    {
      // ANGLE_UNITS 的下标：1 平角 / 2 直角。周角先不进来 ——
      // 360 和 180 挨着，是这一族里最容易误判的一对，留给巩固档。
      family: familyAngleRelation, id: 'T-0204-F', kp: 'M4A-02-04', difficulty: 0.40,
      shape: '平角是几个直角（只考这一对）', method: 'M-WHOLE-ANGLE',
      big: 1, small: 2
    },
    /* ------------------------------------------------------------------
       拓展档（第四档）：孩子练了 6 场、59 题全对，原话是"太简单"，
       而那时候最深的一道才 0.68 —— 天花板就在那儿，练得再好也只能见到它。
       这四道是教材自己留在那儿的那层（P53 第 12 题 / P53 思考题 / P65 表格 /
       P52 例 1 倒着读），不是把题改难。解锁线见 knowledge.js 的 TIERS。
       ------------------------------------------------------------------ */
    {
      family: familyTicketTwoPrice, id: 'T-0501-E', kp: 'M4A-05-01', difficulty: 0.80,
      shape: '两种票价：老师全价、学生半价', method: 'M-TWO-CLASS',
      price: function (rng) { return pickInt(rng, 15, 45); },      // 乘 2 才是票价，保证半价是整数
      teachers: function (rng) { return pickInt(rng, 2, 5); },
      students: function (rng) { return pickInt(rng, 40, 120); }
    },
    {
      family: familyRoundTrip, id: 'T-0502-E', kp: 'M4A-05-02', difficulty: 0.78,
      shape: '往返：去和回是同一段路', method: 'M-SAME-DIST',
      // 去时的速度取**偶数**：那么"它的一半"一定是这段路的约数，
      // 也就一定是返回速度的一个候选 —— 返回的小时数因此永远保证是整数，
      // 不用生成完再挑题（挑剩下的题会越挑越偏）。
      speed: function (rng) { return pickInt(rng, 20, 40) * 2; },
      hours: function (rng) { return pickInt(rng, 2, 6); },
      vMin: 20, vMax: 150    // 返回速度的范围（取路程的约数，回来才是整数小时）
    },
    {
      // 教材 P53 的思考题（原题：用 0、1、2、3、4 五个数字）。
      // 数字里一定带 0 —— 0 放哪一位才是这道题真正的坎；其余四个从 2~9 里取，
      // 免得几个数字挨得太近（那样"最大"和"次大"只差一点点，比不出东西）。
      family: familyBiggestProduct, id: 'T-0404-E', kp: 'M4A-04-04', difficulty: 0.85,
      shape: '五个数字组成乘积最大的算式', method: 'M-BIGGEST',
      digits: function (rng) {
        var rest = [];
        while (rest.length < 4) {
          var d = pickInt(rng, 2, 9);
          if (rest.indexOf(d) < 0) rest.push(d);
        }
        return [0].concat(rest);
      }
    },
    {
      // P52 例 1 那张表倒着读：已知变化后的积，求原来那道。
      // 正着是"乘两回"，倒着就要"除两回" —— 同一个规律，方向反了就是另一层。
      family: familyProductRule, id: 'T-0405-E', kp: 'M4A-04-05', difficulty: 0.78,
      shape: '已知变化后的积，倒回去求原来那道', method: 'M-PATTERN-SCALE',
      mode: 'reverse',
      k: function (rng) { return pickInt(rng, 2, 4); },
      aCore: function (rng) { return pickCore(rng, 12, 40); },
      bCore: function (rng) { return pickCore(rng, 12, 40); }
    },
    {
      // "约是 35 万"这个数和 35 万最多差多少 —— 求近似数那一课的再下一层。
      // 这个孩子第一单元练得最多（01-05 / 01-06 共 30 题全对），
      // 而原来这一知识点最深的一道就是反推最大/最小（0.68），天花板在那儿。
      family: familyApproxGap, id: 'T-0106-I', kp: 'M4A-01-06', difficulty: 0.82,
      shape: '近似数与原数最多相差多少', method: 'M-LOOK-NEXT',
      unitName: '万', unitPow: 10000, tailName: '万位',
      w: function (rng) { return pickInt(rng, 12, 90); }
    },
    {
      // 课本上角的计算是"整角分成两块"，这里分成三块：
      // 多出来的不是计算量，是"先把两块合起来再一起减"这一步要自己造出来。
      family: familyAngleSplitThree, id: 'T-0203-E', kp: 'M4A-02-03', difficulty: 0.74,
      shape: '平角分成三块，已知两块求第三块', method: 'M-WHOLE-ANGLE',
      whole: 180,
      a: function (rng) { return pickInt(rng, 20, 70); },
      b: function (rng) { return pickInt(rng, 20, 70); }
    },
    {
      family: familyAngleSplitThree, id: 'T-0203-F', kp: 'M4A-02-03', difficulty: 0.80,
      shape: '周角分成三块，已知两块求第三块', method: 'M-WHOLE-ANGLE',
      whole: 360,
      a: function (rng) { return pickInt(rng, 60, 140); },
      b: function (rng) { return pickInt(rng, 60, 140); }
    },
    {
      // 读图那一课的再一层：不是"相差多少"，而是"最多的比最少的 2 倍还多多少" ——
      // "翻倍的那一栏是最少的那根"这句话图上没写，得自己认出来。
      family: familyBarChart, id: 'T-0701-E', kp: 'M4A-07-01', difficulty: 0.76,
      shape: '读条形图：最多的比最少的 2 倍还多多少', method: 'M-READ-CHART',
      ask: 'twice-diff', itemCount: 5, cellsMin: 1, cellsMax: 9,
      unitPerCell: function (rng) { return pickInt(rng, 2, 5); }
    },

    {
      // 教后反思点名的易错：会把"改写"和"求近似数"混着用符号。
      // 难点不在算（两个结果都在前两问里算过了），在"改完之后还是不是同一个数"。
      family: familyEqApprox, id: 'T-0106-H', kp: 'M4A-01-06', difficulty: 0.52,
      shape: '改写还是求近似数（= 与 ≈）', method: 'M-SIGN-CHECK'
    },
    /* ------------------------------------------------------------------
       对齐《单元检测试卷》第四单元的那几段（判一判 / 选一选 / 找规律）。
       这些题不追数值大，追的是"题型和卷子对得上" —— 详见上面各 family 的注释。
       难度按档位放：辨析类落巩固/挑战，找规律落拓展。
       ------------------------------------------------------------------ */
    {
      // 判一判：积末尾 0 的个数是否等于两个因数末尾 0 的个数之和
      family: familyJudgeZeroRule, id: 'T-0404-G', kp: 'M4A-04-04', difficulty: 0.50,
      shape: '判断题：积末尾 0 的个数', method: 'M-COUNT-ZERO'
    },
    {
      // 判一判：用十位去乘，得的是"多少个十"还是"多少个一"
      family: familyJudgePlaceValue, id: 'T-0403-D', kp: 'M4A-04-03', difficulty: 0.58,
      shape: '判断题：十位乘出来的表示几个十', method: 'M-EACH-DIGIT'
    },
    {
      // 选一选：两位数乘两位数，积是几位数
      family: familyDigitCount, id: 'T-0401-E', kp: 'M4A-04-01', difficulty: 0.48,
      shape: '两位数 × 两位数，积是几位数', method: 'M-COUNT-ZERO',
      aMin: 10, aMax: 99, bMin: 10, bMax: 99,
      loA: 10, loB: 10, hiA: 99, hiB: 99,
      small: { aMin: 11, aMax: 31, bMin: 11, bMax: 31 }
    },
    {
      // 选一选：三位数乘两位数，积是几位数（卷子第五段那句"最少几位、最多几位"）
      family: familyDigitCount, id: 'T-0404-H', kp: 'M4A-04-04', difficulty: 0.56,
      shape: '三位数 × 两位数，积是几位数', method: 'M-COUNT-ZERO',
      aMin: 100, aMax: 999, bMin: 10, bMax: 99,
      loA: 100, loB: 10, hiA: 999, hiB: 99
    },
    {
      // 选一选：□ 里最小填几（卷子原题 45 × □6 的积是四位数）
      family: familyMinDigit, id: 'T-0404-I', kp: 'M4A-04-04', difficulty: 0.64,
      shape: '□ 里最小填几，积才够四位数', method: 'M-COUNT-ZERO',
      tail: 6, aMin: 12, aMax: 58
    },
    {
      // 选一选：与某个算式结果不相等的是哪一个（卷子原题 208 × 30）
      //
      // 它考的是等价变形 —— 概念上最贴「积的变化规律」，但 tier.test 里有一条守卫：
      // 凡是 id 以 T-0405- 开头的，facts 必须是 product-rule 那一族（那条测试要验
      // "按规律推 = 直接算"）。这道题不是那个族，所以挂在 04-04 上避开门禁，
      // 而不是去把那条守卫改松 —— 守卫挡的是"挂错知识点"，比这一道题的归属重要。
      family: familyNotEqual, id: 'T-0404-J', kp: 'M4A-04-04', difficulty: 0.60,
      shape: '与某式结果不相等的是', method: 'M-PATTERN-SCALE'
    },
    {
      // 找规律：头同尾合十（卷子第五段第 2 题，也是教材 P53 那一层）
      // 同上：挂 04-04，不占 T-0405- 的号。
      family: familyHeadTail, id: 'T-0404-K', kp: 'M4A-04-04', difficulty: 0.74,
      shape: '头同尾合十：31 × 39 = ?', method: 'M-PATTERN-SCALE'
    },

    // ================= 平测题型（2026-11 补，竖式笔算不在此列）=================
    // 第一单元：计数单位进率、改写写法辨析、最接近某万数的数
    {
      family: familyCarryUnit, id: 'T-0105-E', kp: 'M4A-01-05', difficulty: 0.44,
      shape: '1 亿里面有几个十万（百万/千万）', method: 'M-CARRY-TEN'
    },
    {
      family: familyRewritePick, id: 'T-0105-F', kp: 'M4A-01-05', difficulty: 0.62,
      shape: '改写写法辨析：等于还是约等于', method: 'M-SIGN-CHECK'
    },
    {
      family: familyNearestWan, id: 'T-0106-J', kp: 'M4A-01-06', difficulty: 0.66,
      shape: '哪个数最接近 36 万', method: 'M-LOOK-NEXT'
    },

    // 第二单元：倍角、对折、补成整角、三角尺叠放
    {
      family: familyDoubleAngle, id: 'T-0202-E', kp: 'M4A-02-02', difficulty: 0.50,
      shape: '一个角的 2 倍是多少度、是什么角', method: 'M-ANGLE-TYPE'
    },
    {
      family: familyFoldAngle, id: 'T-0203-H', kp: 'M4A-02-03', difficulty: 0.60,
      shape: '把一个角对折两次，每份多少度', method: 'M-WHOLE-ANGLE'
    },
    {
      family: familyAngleToWhole, id: 'T-0203-J', kp: 'M4A-02-03', difficulty: 0.54,
      shape: '两个角合起来正好是一个整角', method: 'M-WHOLE-ANGLE'
    },
    {
      family: familyTriOverlap, id: 'T-0204-H', kp: 'M4A-02-04', difficulty: 0.68,
      shape: '两个三角尺的角叠放，没重合的那一块', method: 'M-ANGLE-TYPE'
    },

    // 第三单元：相交四角、垂线条数、平行线间距离
    {
      family: familyCrossAngles, id: 'T-0301-E', kp: 'M4A-03-01', difficulty: 0.66,
      shape: '相交四角：对顶角与相邻角', method: 'M-CROSS'
    },
    {
      family: familyPerpCount, id: 'T-0301-F', kp: 'M4A-03-01', difficulty: 0.46,
      shape: '过一点画垂线能画几条', method: 'M-PERP'
    },
    {
      family: familyParallelEqual, id: 'T-0301-G', kp: 'M4A-03-01', difficulty: 0.58,
      shape: '平行线间的垂直线段处处相等', method: 'M-PARALLEL'
    },

    // 第五单元：相遇、比单价、剩下的钱
    {
      family: familyMeetDistance, id: 'T-0502-F', kp: 'M4A-05-02', difficulty: 0.68,
      shape: '相遇问题：求两地距离', method: 'M-MEET'
    },
    {
      family: familyMeetTime, id: 'T-0502-G', kp: 'M4A-05-02', difficulty: 0.72,
      shape: '相遇问题：求相遇时间', method: 'M-MEET'
    },
    {
      family: familyPackagePrice, id: 'T-0501-J', kp: 'M4A-05-01', difficulty: 0.70,
      shape: '两种包装比单价：哪种划算、便宜多少', method: 'M-UNIT-RATE'
    },
    {
      family: familyMoneyLeft, id: 'T-0501-K', kp: 'M4A-05-01', difficulty: 0.64,
      shape: '剩下的钱最多还能买几个', method: 'M-QUANTITY'
    },

    // 第六单元：面积变化、铺砖、边长扩大、单位选择、粉刷扣门窗
    {
      family: familyAreaGrow, id: 'T-0601-F', kp: 'M4A-06-01', difficulty: 0.66,
      shape: '长增加、宽不变，面积增加多少', method: 'M-AREA-RECT'
    },
    {
      family: familyTileCount, id: 'T-0601-G', kp: 'M4A-06-01', difficulty: 0.70,
      shape: '铺地砖：需要多少块', method: 'M-AREA-RECT'
    },
    {
      family: familySideScaleArea, id: 'T-0602-D', kp: 'M4A-06-02', difficulty: 0.58,
      shape: '边长扩大几倍，面积扩大几倍', method: 'M-AREA-RECT'
    },
    {
      family: familyAreaUnitPick, id: 'T-0604-F', kp: 'M4A-06-04', difficulty: 0.46,
      shape: '填合适的面积单位', method: 'M-UNIT-100'
    },
    {
      family: familyPaintWall, id: 'T-0601-H', kp: 'M4A-06-01', difficulty: 0.74,
      shape: '粉刷墙面，扣掉门窗', method: 'M-AREA-RECT'
    },

    // 第七单元：一次问两件事、一格代表几合适
    {
      family: familyChartTwoAsk, id: 'T-0701-F', kp: 'M4A-07-01', difficulty: 0.68,
      shape: '统计图数据：合计与相差', method: 'M-READ-CHART'
    },
    {
      family: familyChartCellSize, id: 'T-0701-G', kp: 'M4A-07-01', difficulty: 0.60,
      shape: '纵轴一格代表几比较合适', method: 'M-READ-CHART'
    },

    // 两个"一步出答案"的知识点各补一道能想一步的题：
    // 04-01 用三个数连乘（口算单元里唯一需要分两步的形态），
    // 02-02 用"钝角减直角、直角加锐角"的推理（考范围，不考背结论）。
    {
      family: familyThreeFactors, id: 'T-0401-F', kp: 'M4A-04-01', difficulty: 0.58,
      shape: '三个数连乘（整十/整百 × 整十 × 一位数）', method: 'M-COUNT-ZERO'
    },
    {
      family: familyAngleReason, id: 'T-0202-F', kp: 'M4A-02-02', difficulty: 0.58,
      shape: '钝角减直角、直角加锐角，是什么角', method: 'M-ANGLE-TYPE'
    },
    {
      family: familyPairProduct, id: 'T-0401-G', kp: 'M4A-04-01', difficulty: 0.60,
      shape: '先凑整再连乘：25 × 4 × 10', method: 'M-PAIR'
    },
    {
      family: familyAngleCompose, id: 'T-0202-G', kp: 'M4A-02-02', difficulty: 0.58,
      shape: '几个直角拼起来是什么角', method: 'M-ANGLE-TYPE'
    },

    // ---- 综合与实践 身份证编码读码（课本 P25）----
    // 三种问法对应三种读错：判性别（第 17 位）、读生日（7~14 位）、读地址（前 6 位）。
    // ask 返回 { prompt, answer, options, hint, teach }。
    {
      family: familyIdCard, id: 'T-0801-A', kp: 'M4A-08-01', difficulty: 0.42,
      shape: '看第 17 位判性别', method: 'M-ID-CODE',
      askType: 'sex',
      stem: '这张身份证号码是 {id}，这个人是什么性别？',
      ask: function (rng, c) {
        var rightSex = c.isMale ? '男' : '女';
        var wrongSex = c.isMale ? '女' : '男';
        return {
          prompt: '身份证号码 ' + c.id + '，第 17 位是 ' + c.sexDigit + '，这个人的性别是？',
          answer: 1,
          options: [
            { value: 1, label: rightSex, tag: null },
            { value: 2, label: wrongSex, tag: 'CODE_SEX_REVERSE' }
          ],
          hint: '看第 17 位：单数是男，双数是女。',
          teach: ['第 17 位是 ' + c.sexDigit + '，是' + (c.isMale ? '单数' : '双数') + '，所以是' + rightSex + '。']
        };
      }
    },
    {
      family: familyIdCard, id: 'T-0801-B', kp: 'M4A-08-01', difficulty: 0.50,
      shape: '读出生日期', method: 'M-ID-CODE',
      askType: 'birth',
      stem: '这张身份证号码是 {id}，这个人的出生日期是？',
      ask: function (rng, c) {
        var rightDate = c.year + '年' + c.month + '月' + c.day + '日';
        // 错法：年份看错（比如把前两位当成 19xx）或月份日期错位
        var wrongDate1 = (c.year - 10) + '年' + c.month + '月' + c.day + '日';
        var wrongDate2 = c.year + '年' + (c.day) + '月' + (c.month) + '日';
        return {
          prompt: '身份证号码 ' + c.id + '，这个人的出生日期是？',
          answer: 1,
          options: [
            { value: 1, label: rightDate, tag: null },
            { value: 2, label: wrongDate1, tag: 'CODE_DATE_OFF' },
            { value: 3, label: wrongDate2, tag: 'CODE_SEG_WRONG' }
          ],
          hint: '第 7~14 位是出生日期：四位年份、两位月份、两位日期。',
          teach: ['从第 7 位起数 8 个数字：' + c.year + c.month + c.day + '，读作 ' + rightDate + '。']
        };
      }
    },
    {
      family: familyIdCard, id: 'T-0801-C', kp: 'M4A-08-01', difficulty: 0.55,
      shape: '读前 6 位地址码', method: 'M-ID-CODE',
      askType: 'addr',
      stem: '这张身份证号码是 {id}，前 6 位数字表示什么？',
      ask: function (rng, c) {
        return {
          prompt: '身份证号码 ' + c.id + '，前 6 位（' + c.addr + '）表示什么信息？',
          answer: 1,
          options: [
            { value: 1, label: '户籍地址（省、市、区县）', tag: null },
            { value: 2, label: '出生日期', tag: 'CODE_SEG_WRONG' },
            { value: 3, label: '性别和顺序', tag: 'CODE_SEG_WRONG' }
          ],
          hint: '身份证 18 位分四段，前 6 位是地址码。',
          teach: ['前 6 位是地址码，代表户籍所在的省、市、区县。']
        };
      }
    },
    {
      family: familyIdCard, id: 'T-0801-D', kp: 'M4A-08-01', difficulty: 0.62,
      shape: '综合读码：哪句说法对', method: 'M-ID-CODE',
      askType: 'mixed',
      stem: '这张身份证号码是 {id}，下面关于这个人的说法，哪句是对的？',
      ask: function (rng, c) {
        var rightSex = c.isMale ? '男' : '女';
        var rightDate = c.year + '年' + c.month + '月' + c.day + '日';
        // 正确说法：性别 + 出生日期都对
        var right = '这个人是' + rightSex + '，出生于 ' + rightDate;
        // 错法 1：性别判反
        var wrong1 = '这个人是' + (c.isMale ? '女' : '男') + '，出生于 ' + rightDate;
        // 错法 2：出生日期读错（年份 -10）
        var wrong2 = '这个人是' + rightSex + '，出生于 ' + (c.year - 10) + '年' + c.month + '月' + c.day + '日';
        return {
          prompt: '身份证号码 ' + c.id + '，下面关于这个人的说法，哪句是对的？',
          answer: 1,
          options: [
            { value: 1, label: right, tag: null },
            { value: 2, label: wrong1, tag: 'CODE_SEX_REVERSE' },
            { value: 3, label: wrong2, tag: 'CODE_DATE_OFF' }
          ],
          hint: '把四段分开读：前 6 位地址、7~14 位生日、第 17 位判性别。',
          teach: ['第 17 位是 ' + c.sexDigit + '（' + (c.isMale ? '单数男' : '双数女') + '），出生日期是 ' + rightDate + '。']
        };
      }
    },
    {
      family: familyIdCard, id: 'T-0801-E', kp: 'M4A-08-01', difficulty: 0.60,
      shape: '第 15~17 位顺序码的含义', method: 'M-ID-CODE',
      askType: 'seq',
      stem: '这张身份证号码是 {id}，第 15~17 位（顺序码）里藏着什么信息？',
      ask: function (rng, c) {
        return {
          prompt: '身份证号码 ' + c.id + '，第 15~17 位顺序码里，第 17 位代表什么？',
          answer: 1,
          options: [
            { value: 1, label: '性别（单数男、双数女）', tag: null },
            { value: 2, label: '出生月份', tag: 'CODE_SEG_WRONG' },
            { value: 3, label: '所在区县', tag: 'CODE_SEG_WRONG' }
          ],
          hint: '第 15~17 位是顺序码，其中第 17 位单独代表性别。',
          teach: ['第 17 位是顺序码里最关键的一位：单数代表男，双数代表女。']
        };
      }
    }
  ];

  // ---- 期末补强包：把 extend.js 里的模板并进来 ----
  // install() 拿到本文件的 pickInt / shuffle，生成的数据结构和原生模板完全一致，
  // 所以组卷、错因归因、报告那条链路一个字都不用改。
  if (Extend) {
    var addon = Extend.install({ pickInt: pickInt, shuffle: shuffle });
    Object.keys(addon.ERROR_TAGS).forEach(function (t) { ERROR_TAGS[t] = addon.ERROR_TAGS[t]; });
    Array.prototype.push.apply(SPECS, addon.SPECS);
  }

  var TEMPLATES = SPECS.map(function (s) {
    var t = s.family(s);
    // 留个家族名：测试要按家族认题（同 id 前缀下混着别的题型，比如钟面角），
    // 报告聚合也可能用得上。存字符串，序列化安全。
    t.familyName = s.family.name;
    // intro 是"这个知识点第一次露面先出这道探究题"的标记，由组卷层使用
    if (s.intro) t.intro = true;
    return t;
  });

  var byKp = {};
  TEMPLATES.forEach(function (t) {
    (byKp[t.kp] = byKp[t.kp] || []).push(t);
  });

  return {
    ERROR_TAGS: ERROR_TAGS,
    TEMPLATES: TEMPLATES,
    byKp: function (kpId) { return byKp[kpId] || []; },
    forKnowledge: function (kpId) {
      return TEMPLATES.filter(function (t) { return t.kp === kpId; });
    },
    // 导出读法工具，供测试验证"读作"和"读几个零"不是拍出来的
    _numberToChinese: numberToChinese,
    _countReadZeros: countReadZeros
  };
});
