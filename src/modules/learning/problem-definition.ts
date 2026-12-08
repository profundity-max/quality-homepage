import type { Card, Course, Module, Question } from "./course";

type Option = [label: string, explanation: string, misconception?: string];

function question(
  id: string,
  card: Card,
  objective: string,
  level: Question["level"],
  prompt: string,
  correct: number,
  options: [Option, Option, Option],
): Question {
  return {
    id,
    card: card.id,
    objective,
    knowledge: card.id.replace("-C", "-K"),
    level,
    difficulty: level > 2 ? "进阶" : "基础",
    prompt,
    correct,
    options: options.map(([label, explanation, misconception]) => ({
      label,
      explanation,
      misconception,
    })),
  };
}

const priority: Card = {
  id: "PD-C1",
  kind: "选题",
  title: "先选一件事调查",
  sections: [0, 1, 2, 3, 15, 16],
  body: "同一班报了两类问题：VC 厚度超上限，还有外箱标签印歪。先问这次要解决什么，再选和目标最相关的一类。若同类问题很多，就用同一段时间的数据，按目标选一个指标来排序，例如不合格件数、返工成本或交付风险。",
};
const what: Card = {
  id: "PD-C2",
  kind: "What",
  title: "具体哪一项不符合要求",
  sections: [4, 5, 11],
  body: "工艺图规定 VC 中心点厚度不得超过 0.65 mm。检验员用同一量具、测点和方法复测，最厚的一件是 0.69 mm。现在可以把「这批 VC 好像有点厚」改写成「中心点厚度超过上限，最大实测 0.69 mm」。换个测点，得到的是另一项信息。",
};
const where: Card = {
  id: "PD-C3",
  kind: "Where",
  title: "在哪里测到，来自哪条线",
  sections: [6, 12],
  body: "追溯条码显示，发货前检验查到的超厚件来自 2 号线；异常都测在图纸标出的中心点。交接时分别写产品测点、检出位置和生产来源。若是外观压痕，还可以把零件按同一方向摆放，将压痕标在同一张图上，便于比较。",
};
const when: Card = {
  id: "PD-C4",
  kind: "When",
  title: "用两次抽查框住变化时间",
  sections: [7, 13],
  body: "按生产时段看记录：10:30 抽查未见超厚，11:00 的生产样品第一次测到超厚，14:00 才收到报告。把「10:30 最后已知无超厚、11:00 首次已知超厚」写进问题描述。用时间顺序整理这些记录，就能缩小要查的时段。样品之间发生了什么，还要继续核实。",
};
const amount: Card = {
  id: "PD-C5",
  kind: "How Much",
  title: "把实检数和待追溯数量分开",
  sections: [8, 9],
  body: "11:00 及以后涉及两批 VC，共 200 件。检验员从这两批合计抽查了 40 件，其中 6 件超厚。确认写法是「实检 6/40 件超厚，占 15.0%；两批共 200 件待追溯」。40 是有检验结果的件数，200 用来决定追查范围。",
};
const handoff: Card = {
  id: "PD-C6",
  kind: "交接判断",
  title: "把已看到的事实交给工程",
  sections: [9, 10, 12, 13, 14, 15, 16],
  body: "有人说可能是 2 号线某套压合工具的问题。检验记录能证明中心点厚度超了多少，工具的说法要等工程核对。交接正文先写 3W1H，也就是前面四条信息：哪项异常、在哪发现、何时出现、有多少。交前再检查判定方法是否一致，是否把未经验证的原因写成了结论。",
};

const modules: Module[] = [
  {
    id: "PD-M1",
    title: "选问题",
    objective: "M1",
    behavior: "按目标选择一个要调查的 VC 异常。",
    cards: [priority],
    checks: [
      question(
        "PD-Q1",
        priority,
        "M1",
        3,
        "标签印歪的数量更多，但今天要解决的是 VC 放不进装配槽。你先查哪项？",
        1,
        [
          [
            "先查外箱标签印歪",
            "标签另列，和这次装配目标没有直接关系。",
            "选题和目标不一致",
          ],
          ["先查 VC 厚度超上限", "厚度与装配空间直接相关，可以先核实这一条。"],
          [
            "把标签和厚度合成一个问题",
            "合并后很难用同一标准调查或评估。",
            "把不同问题合并",
          ],
        ],
      ),
    ],
  },
  {
    id: "PD-M2",
    title: "写异常",
    objective: "M2",
    behavior: "说清规格、测点和实际超出多少。",
    cards: [what],
    checks: [
      question(
        "PD-Q2",
        what,
        "M2",
        3,
        "哪条记录让下一班可以按同一方法复测？",
        0,
        [
          [
            "中心点厚度上限 0.65 mm；最大实测 0.69 mm",
            "测点、上限、方向和实测值都写清了。",
          ],
          [
            "最厚点 0.69 mm，具体测点未知",
            "下一班无法照着找同一个测点。",
            "缺少测量位置",
          ],
          [
            "中心点厚度偏大，肉眼可见",
            "描述没有给出判定限值或实测量。",
            "判定无法复核",
          ],
        ],
      ),
    ],
  },
  {
    id: "PD-M3",
    title: "定位",
    objective: "M3",
    behavior: "区分产品测点、检出位置和生产来源。",
    cards: [where],
    checks: [
      question("PD-Q3", where, "M3", 2, "交接表的「在哪发现」应填哪一项？", 2, [
        ["2 号线", "这是生产来源。", "把生产来源当检出位置"],
        ["VC 中心点", "这是产品上的测量位置。", "把产品测点当工位"],
        ["发货前厚度检验", "在这道检验中识别了异常，实际形成工序仍待查。"],
      ]),
    ],
  },
  {
    id: "PD-M4",
    title: "找时间",
    objective: "M4",
    behavior: "从记录中找出最后已知正常和首次已知异常。",
    cards: [when],
    checks: [
      question(
        "PD-Q4",
        when,
        "M4",
        3,
        "要追查最早出现超厚的时段，应先核对哪个区间？",
        1,
        [
          [
            "从 14:00 收到报告开始",
            "报告时间晚于异常样品生产时间。",
            "把报告时间当起点",
          ],
          [
            "10:30 最后已知无超厚至 11:00 首次已知超厚之间",
            "两次抽查给出了当前可用的边界。",
          ],
          [
            "认定 11:00 整开始超厚",
            "该点是首次观察到异常，仍无法确定实际开始时刻。",
            "把首次观测当精确时刻",
          ],
        ],
      ),
    ],
  },
  {
    id: "PD-M5",
    title: "数影响",
    objective: "M5",
    behavior: "用实检分母计算比例，另外记录疑似范围。",
    cards: [amount],
    checks: [
      question(
        "PD-Q5",
        amount,
        "M5",
        3,
        "仓库说「200 件里只有 6 件超厚」。你会怎样修正？",
        0,
        [
          [
            "200 件待追溯，目前实检 40 件，6 件超厚",
            "这句话支持安排追溯，也如实记录观察结果。",
          ],
          [
            "确认批次超厚率为 6/200",
            "160 件还没有检验结果。",
            "把未检件当已检件",
          ],
          [
            "确认全部 200 件都按 15.0% 报不良",
            "局部样本的比例不能写成整批的实绩。",
            "把样本比例当整批结果",
          ],
        ],
      ),
    ],
  },
  {
    id: "PD-M6",
    title: "分清线索",
    objective: "M6",
    behavior: "将观察记录和待验证的原因分开。",
    cards: [handoff],
    checks: [
      question(
        "PD-Q6",
        handoff,
        "M6",
        4,
        "同事怀疑压合工具，应该把这句话存在哪里？",
        2,
        [
          [
            "放在正文开头，写成已经查到的原因",
            "尚无同件工序记录或对照，不能当作已验证原因。",
            "提前定因",
          ],
          ["从记录里彻底删除", "工程还可以用它安排检查。", "丢掉待验证线索"],
          [
            "单列待验证线索，正文保留已测事实",
            "下一班既能复查现象，也能看到调查方向。",
          ],
        ],
      ),
    ],
  },
];

const post = [
  question(
    "PD-POST1",
    what,
    "M2",
    4,
    "另一款 VC 在装配平台上有一角翘起。工程要求量化该异常，你会记录什么？",
    1,
    [
      [
        "继续沿用中心点厚度上限 0.65 mm",
        "这是另一个产品的教学厚度限值，不能判断翘起。",
        "沿用其他产品或特性的规格",
      ],
      [
        "按这款 VC 的平面度图纸与测量方法，记录基准、翘起位置和该特性的实测",
        "根据当前产品和现象选择可复核的判定依据。",
      ],
      [
        "只拍一张角部照片",
        "照片能显示形态，无法单独说明是否超过规范。",
        "缺少判定依据",
      ],
    ],
  ),
  question(
    "PD-POST2",
    handoff,
    "M6",
    4,
    "两条线都做 VC 密封检验，但用了不同判定限值。A 线报告 2/80 不通过，B 线 6/80 不通过。怎样交接？",
    0,
    [
      [
        "分别保留两条记录和判定条件；先用适用且可比的口径复核，再比较线别",
        "数值与测量条件一起记录，才能解释差异。",
      ],
      [
        "直接写 B 线的密封工艺较差",
        "判定差异也可能造成结果不同。",
        "把不可比的比例写成工艺结论",
      ],
      [
        "只写总体 8/160 并删除两条线的原记录",
        "这样会掩盖判定条件差异，难以复核。",
        "混合不同口径",
      ],
    ],
  ),
];

const simulation: Course["simulation"] = {
  title: "VC 密封异常交接",
  stages: [
    {
      title: "用一份新记录写交接",
      evidence:
        "7 月 8 日 16:20，发货前做密封检验时，发现 3 号线的 VC 有漏气。检验标准规定漏率上限为 0.10 Pa·L/s，最大实测 0.18 Pa·L/s。下表按样品生产时间排列，三次用了同一检验方法。15:00 及之后对应 A17、A18 两批，共 120 件。交班时有人怀疑密封机的夹具松了，设备记录还未核对。",
      table: {
        label: "VC 密封检验记录",
        headers: ["样品生产时间", "漏率超限件数", "实检件数"],
        rows: [
          ["14:30", "0", "15"],
          ["15:00", "3", "15"],
          ["15:30", "2", "10"],
        ],
      },
      writeUp: {
        prompt: "写一段交接，说明哪项异常、在哪发现、何时出现、有多少",
        criteria: [
          "写出异常特性、上限和最大实测值",
          "写出检出环节和产品生产来源",
          "用最后已知正常与首次观察到异常的生产时间描述范围",
          "分别写出实检比例和待追溯范围",
          "将未经验证的原因单列",
        ],
        checklist: [
          "漏率上限 0.10 Pa·L/s，最大实测 0.18 Pa·L/s",
          "发货前密封检验检出，产品来自 3 号线",
          "14:30 最后一次抽查未见超限，15:00 样品首次检出",
          "15:00 及之后实检 25 件，5 件超限，占 20%；A17、A18 两批共 120 件待追溯",
          "夹具松动是待验证线索",
        ],
        example:
          "7 月 8 日 16:20 发货前密封检验发现，3 号线 VC 漏率超过 0.10 Pa·L/s，最大实测 0.18 Pa·L/s。14:30 的样品未见超限，15:00 的样品首次检出。15:00 及之后实检 25 件，5 件超限，占 20%。A17、A18 两批共 120 件待追溯。待验证线索：密封机夹具可能松动。",
      },
      question: question(
        "PD-CASE-SEAL",
        handoff,
        "M6",
        4,
        "你还会附上什么，让下一班能找到这两批实物？",
        1,
        [
          [
            "只附漏率最高那件的照片",
            "照片可帮助识别样品，但无法定位两批货。",
            "交接缺少追溯凭据",
          ],
          [
            "附两批批号、抽检原始记录和待核实的实物去向",
            "下一班可以核对数字，并找到仓库和线上对应的实物。",
          ],
          [
            "附口头怀疑的压合工具编号作为批号",
            "设备标识可做追溯线索，批号用于定位实物，二者含义不同。",
            "混淆设备和批次标识",
          ],
        ],
      ),
    },
  ],
  closeout:
    "下次接到一条 VC 异常，先把问题选准，再逐项补齐异常特性、位置、时间和影响。用原始记录核对交接单，把待验证的假设单列。",
};

export const problemDefinitionCourse: Course = {
  id: "rca-problem-definition",
  version: "2.0",
  title: "RCA 问题定义",
  intro: "用一次 VC 均热板厚度异常，学会把现场消息写成下一班能复查的交接。",
  minutes: "约 12–18 分钟（设计估计）",
  scenario:
    "VC（Vapor Chamber，均热板）是用于把热量摊开的薄板。一批均热板准备发货时，检验员说：「有几片比图纸要求厚，装到设备里可能会顶住。」工程同事需要你把这句话写清楚，交给下一班调查。",
  scenarioInstruction:
    "这是教学模拟。每学一个知识点，就用同一批均热板补齐一条信息。最后把这些信息写成一段交接。",
  inlineChecks: true,
  selfStudy: true,
  map: [
    {
      title: "先确定查什么",
      steps: ["按目标选问题", "说清哪项不合格", "记录检出点与生产来源"],
    },
    {
      title: "补齐事实再交接",
      steps: ["框出变化时间", "计算实检比例并圈定范围", "分开事实和原因线索"],
    },
  ],
  modules,
  pre: [],
  post,
  simulation,
  sources: [
    {
      label: "Eaton 的超薄均热板说明",
      href: "https://www.eaton.com/us/en-us/catalog/thermal-management-solutions/ultra-thin-vapor-chambers.html",
    },
    {
      label: "ASQ 8D 的问题描述与原因验证",
      href: "https://asq.org/quality-resources/eight-disciplines-8d",
    },
  ],
  coverage: [
    { section: 0, topic: "导言：从异常通报到可分析描述", cards: ["PD-C1"] },
    { section: 1, topic: "按目标选择优先问题", cards: ["PD-C1"] },
    { section: 2, topic: "按失效模式缩小调查范围", cards: ["PD-C1"] },
    { section: 3, topic: "Pareto 与指标口径", cards: ["PD-C1"] },
    { section: 4, topic: "3W1H 与诊断阶段分工", cards: ["PD-C2", "PD-C6"] },
    { section: 5, topic: "What：特征、规格、差距", cards: ["PD-C2"] },
    { section: 6, topic: "Where：位置、检出与追溯", cards: ["PD-C3"] },
    { section: 7, topic: "When：从生产记录找区间", cards: ["PD-C4"] },
    { section: 8, topic: "How Much：分母、幅度与范围", cards: ["PD-C5"] },
    { section: 9, topic: "一份可复核的 3W1H 描述", cards: ["PD-C5", "PD-C6"] },
    { section: 10, topic: "事实与候选原因", cards: ["PD-C6"] },
    { section: 11, topic: "量测条件与统一判定", cards: ["PD-C2"] },
    { section: 12, topic: "照片、量测和位置分布", cards: ["PD-C3", "PD-C6"] },
    { section: 13, topic: "补数据再更新问题范围", cards: ["PD-C4", "PD-C6"] },
    { section: 14, topic: "问题描述的评审六问", cards: ["PD-C6"] },
    { section: 15, topic: "结语：定义问题的动作", cards: ["PD-C1", "PD-C6"] },
    {
      section: 16,
      topic: "图解：选题、数据与证据",
      cards: ["PD-C1", "PD-C3", "PD-C5", "PD-C6"],
    },
  ],
  comparison: [
    [
      "内容组织",
      "原文十四节、结语和图解",
      "六个短知识点，沿同一批 VC 的记录展开",
    ],
    ["学习路径", "按章节阅读", "直接进入情景，学完一项就做一次判断"],
    ["核心知识覆盖", "原文章节和图解", "十七项映射到学习卡"],
    ["学习交互", "阅读文字与图表", "同页学习和答题，最后撰写交接"],
    ["学习反馈", "自行核对示例", "逐题解释判断依据，交接稿提供自评范例"],
    [
      "能力评估",
      "理解例文与六问清单",
      "六次随堂判断、一次书面交接、两道新情景课末题",
    ],
    ["实际工作应用", "厚度及外观缺陷示例", "模拟 VC 厚度异常和下一班交接"],
    ["知识查询便利性", "原文目录和图解", "课程卡片按原文节点跳转"],
    ["预计学习时间", "按需查询，未计时", "约 12–18 分钟，设计估计"],
    [
      "后续课程复用能力",
      "文章阅读入口",
      "课程数据沿用学习中心登记，支持随堂题与卡片同页",
    ],
  ],
  reviewDays: [1, 7, 30],
};

export function getProblemDefinitionAnchors(
  toc: { id: string; text: string }[],
) {
  const anchors: Record<number, string> = {};
  for (const { id, text } of toc) {
    const section = Number(text.match(/^\s*(\d{1,2})\s*[.．、]/)?.[1]);
    if (section >= 1 && section <= 14) anchors[section] ??= id;
    if (/先把问题描述清楚/.test(text)) anchors[0] ??= id;
    if (/最后.*四件事|一句话总结/.test(text)) anchors[15] ??= id;
    if (/图解.*定义问题/.test(text)) anchors[16] ??= id;
  }
  return anchors;
}
