DO $migration$
DECLARE
  dictionary_topic_id uuid;
  steward_id uuid;
  new_article_id uuid;
  published_time timestamptz;
  dictionary_aliases text[] := ARRAY['品质辞典', '质量辞典', 'Quality Dictionary'];
BEGIN
  IF EXISTS (SELECT 1 FROM schema_migrations WHERE name = '0022_quality_dictionary.sql') THEN
    RETURN;
  END IF;

  INSERT INTO sections (id, stable_id, name, parent_id, sort_order)
  SELECT gen_random_uuid(), 'quality-terminology', '品质术语', parent.id,
    coalesce((SELECT max(s.sort_order) FROM sections s WHERE s.parent_id = parent.id), -1) + 1
  FROM sections parent WHERE parent.stable_id = 'quality-knowledge'
  ON CONFLICT (stable_id) DO NOTHING;

  INSERT INTO topics (id, stable_id, section_id, name, sort_order)
  SELECT gen_random_uuid(), 'quality-dictionary', id, '质量词典', 0
  FROM sections WHERE stable_id = 'quality-terminology'
  ON CONFLICT (stable_id) DO NOTHING;

  SELECT id INTO STRICT dictionary_topic_id FROM topics WHERE stable_id = 'quality-dictionary';

  -- Existing portals have a steward. A fresh database without editors keeps a draft.
  SELECT id INTO steward_id FROM users
  WHERE disabled_at IS NULL AND role IN ('administrator', 'editor')
  ORDER BY CASE WHEN normalized_username = 'lou' THEN 0
                WHEN role = 'administrator' THEN 1 ELSE 2 END, created_at, id
  LIMIT 1;

  IF steward_id IS NOT NULL THEN
    published_time := now();
  END IF;

  INSERT INTO articles (id, stable_id, title, summary, body_markdown, primary_topic_id,
    tags, content_owner_id, status, next_review_at, published_at, published_updated_at)
  VALUES (
    gen_random_uuid(), 'quality-dictionary', '质量词典',
    '收录 26 个质量与制造常用术语，提供中英文名称、定义及部分指标的公式和使用说明。',
$markdown$
原稿：Lou，Quality Dictionary Rev 1.0，2025-10-27 首版。

## Quality · 质量

**Quality is conformance to requirements.** 质量就是符合要求。

它不是“好”或“坏”的主观判断，而是产品或服务在多大程度上满足已定义的标准与需求。若符合要求，则为有质量；若偏离要求，即为缺陷。

**Deconstruction · 解构**

1. **Define Requirements · 明确需求**
   - 是否有 Spec？
   - Spec 是否清晰、可量化、可执行、可追溯？
2. **Build to Spec · 按规范制造**
   - 是否有 SIP/SOP？
   - 是否有执行并记录？
   - 人员和设备是否有检验能力？MSA

> 引导团队从“追求好”转为“确保符合”。
>
> “Quality has to be defined as conformance to requirements, not as goodness.” — Philip B. Crosby

## Cost of Quality · 质量成本

Total cost incurred to ensure and improve quality, including both prevention and failure-related expenses.

企业为确保与提升质量所发生的全部费用，包括预防与故障相关成本。

**Components · 组成**

1. **Prevention Cost · 预防成本**：避免缺陷发生的费用，如质量计划、培训、过程控制、审核、改进活动等。
2. **Appraisal Cost · 鉴定成本**：评定产品符合性所需费用，如进料检验、制程检验、终检、校准与试验损耗等。
3. **Internal Failure Cost · 内部故障成本**：出货前因不合格造成的损失，如废品、返修、复验、停机、降级等。
4. **External Failure Cost · 外部故障成本**：出货后因质量问题引起的损失，如索赔、维修、退换、信誉损害等。

**Purpose · 目的**：通过识别质量成本结构，引导资源投入预防端，减少故障性支出。

## ORT · 持续可靠性测试

**On-going Reliability Test**

Continuous testing of semi-finished or finished products after key process steps to verify stability and avoid batch failures.

在关键工序后对半成品或成品持续进行可靠性测试，以验证稳定性并避免批量不良。

## MIL · 主要问题清单

**Major Issue List**

Central list for collecting, categorizing, tracking and closing major issues.

用于重大问题的收集、分类、追踪与闭环。

## FATP · 最终组装检测与包装

**Final Assembly Test & Packaging**

Final assembly, test and pack process for finished products (like iPhone).

定义成品的最终组装、检测与包装流程。原稿示例为 TVC 下游成品。

## FPY · 直通率

**First Pass Yield**

Percentage of units that pass all inspection points the first time without rework.

在生产过程中一次通过所有检验的产品比例。

**Formula · 公式**：FPY = p₁ × p₂ × p₃ × …（各工站首次良率相乘）。

**Purpose · 目的**：衡量制程效率与一次合格率，是量产健康度关键指标。

**Notes · 备注**：返修品不计入 FPY，用于识别隐藏损失与工站瓶颈。

## POR · 过程工艺记录

**Process of Record**

Documented set of approved process standards such as DFM and CQP.

经批准的制造工艺与质量文件集合，如 DFM、CQP 等。

## DFM · 制造设计

**Design for Manufacturing**

Design principle to ensure product is optimized for efficient, repeatable manufacturing.

确保产品结构适合高效、可重复制造的设计原则。

## AQL · 可接受质量水平

**Acceptable Quality Limit**

Maximum defect level considered acceptable for a sample lot.

抽样批中可被接受的不良率上限。

## Defect Classification · 缺陷等级

- **CRI / Critical · 致命缺陷**：安全或功能失效。
- **MAJ / Major · 主要缺陷**：影响功能。
- **MIN / Minor · 次要缺陷**：不影响功能。

## CAR / SCAR / PCAR · 纠正措施请求

Formal requests to eliminate root causes of nonconformity and prevent recurrence.

用于消除不合格根因并防止再发的正式请求。SCAR 指供应商（Supplier），PCAR 指过程（Process）。

## QCP · 质量控制计划

**Quality Control Plan**

Dynamic plan defining how quality is controlled throughout a product’s life cycle.

在产品全生命周期内规定质量控制方法的动态计划。

## 5M1E Framework · 分析法

Man · Machine · Material · Method · Measurement · Environment

用于分析质量波动六要素：人、机、料、法、测、环。

## 3W1H Framework · 问题描述法

What · Where · When · How Much

帮助清晰完整地描述问题，避免信息遗漏。好的问题描述是解决问题的一半。

## PDCA Cycle · 质量循环

Plan → Do → Check → Act

循环式质量改进法，确保目标达成并持续改善。

## FIFO · 先进先出

**First In First Out**

Ensure oldest lots are used first to prevent quality risks.

保证先入库的物料先使用，以防质量风险。

## QP – QC – QI Trilogy · 质量三步曲

Quality Plan → Quality Control → Quality Improve

从计划、控制到改进的连续质量管理路径。

## PPM · 百万分率

**Parts Per Million**

Defects per million units. 1 PPM = 0.0001%.

每百万件中的不良数量，用于衡量不良率。

## FA · 失效分析

**Failure Analysis**

Identify root cause (RC) and define corrective / preventive actions (CA / PA).

通过分析失效模式找出根因并制定纠正、预防措施。

## Yield Reports · 良率报告

Daily / Weekly / Overall / Station / Process / Cosmetic / Dimension Yield.

包含良率日报、周报、总体、工站、制程及外观、尺寸良率分析。

## FMEA · 失效模式与影响分析

**Failure Mode and Effects Analysis**

Identify potential failure modes, their causes and effects, and prioritize actions.

识别潜在失效模式及后果并制定预防措施。包括 DFMEA 与 PFMEA。

## OEE · 设备综合效率

**Overall Equipment Effectiveness**

OEE = Availability × Performance × Quality

设备综合效率，表示实际产能相对理论产能的比值。

## Line Buy-Off · 产线验收

Planned verification and stress testing to approve entire production line readiness.

通过验证与压力测试确认整线达产条件。

## Machine Buy-Off · 设备验收

Validation of equipment performance and stability before mass production.

在量产前验证设备性能与稳定性。

## PRQ · 量产后验证导入

**Post Ramp Qualification**

Simplified NPI process for new factory, supplier or process after MPP.

针对新工厂、供应商或工艺的量产后导入验证程序。

## σ / Sigma · 标准差

Statistical measure of dispersion representing data variation.

用于衡量数据离散程度的统计指标。
$markdown$,
    dictionary_topic_id, ARRAY['品质术语'], steward_id,
    CASE WHEN steward_id IS NULL THEN 'draft' ELSE 'published' END,
    published_time + interval '180 days', published_time, published_time
  )
  ON CONFLICT (stable_id) DO NOTHING
  RETURNING id INTO new_article_id;

  IF new_article_id IS NOT NULL THEN
    INSERT INTO article_aliases (id, article_id, alias)
    SELECT gen_random_uuid(), new_article_id, alias
    FROM unnest(dictionary_aliases) AS alias;

    IF published_time IS NOT NULL THEN
      INSERT INTO article_versions (
        id, article_id, version, kind, title, summary, body_markdown,
        primary_topic_id, tags, content_owner_id, next_review_at,
        aliases, source_updated_at, created_at
      )
      SELECT gen_random_uuid(), id, 1, 'publish', title, summary, body_markdown,
        primary_topic_id, tags, content_owner_id, next_review_at,
        dictionary_aliases, published_time, published_time
      FROM articles WHERE id = new_article_id;
    END IF;
  END IF;

  INSERT INTO schema_migrations (name) VALUES ('0022_quality_dictionary.sql');
END
$migration$;
