"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { sendCenterActivity } from "@/ui/center-activity-tracker";
import type { Card, Course, Question } from "@/modules/learning/course";
import {
  isVolatile,
  updateCourseProgress,
  useCourseProgress,
  type Choice,
  type Practice,
  type Progress,
} from "./course-progress";
import styles from "./learning.module.css";

function AnswerFeedback({
  question,
  selected,
  review,
}: {
  question: Question;
  selected: number;
  review?: () => void;
}) {
  return (
    <div className={styles.feedback}>
      <p>
        <strong>
          {selected === question.correct ? "判断正确" : "需要复核"}
        </strong>
      </p>
      <ul>
        {question.options.map((option, index) => (
          <li
            key={option.label}
            className={
              index === question.correct
                ? styles.correctOption
                : index === selected
                  ? styles.wrongOption
                  : undefined
            }
          >
            <strong>
              {index === question.correct ? "正确答案 · " : ""}
              {index === selected
                ? index === question.correct
                  ? "你的选择 · "
                  : "你的选择（错误） · "
                : ""}
              {option.label}
            </strong>
            <p>
              {option.misconception ? `误区：${option.misconception}。` : ""}
              {option.explanation}
            </p>
          </li>
        ))}
      </ul>
      {review && (
        <button type="button" onClick={review}>
          回顾相关卡片
        </button>
      )}
    </div>
  );
}

function Choices({
  question,
  value,
  onSelect,
}: {
  question: Question;
  value?: number;
  onSelect: (answer: number) => void;
}) {
  return (
    <fieldset className={styles.choices}>
      <legend>{question.prompt}</legend>
      {question.options.map((option, index) => (
        <label key={option.label}>
          <input
            type="radio"
            name={question.id}
            checked={value === index}
            onChange={() => onSelect(index)}
          />
          <span>{option.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

function PracticeQuestion({
  question,
  progress,
  commit,
  review,
  ready = true,
}: {
  question: Question;
  progress?: Practice;
  commit: (answer: number) => void;
  review?: () => void;
  ready?: boolean;
}) {
  const [answer, setAnswer] = useState<number>();
  const [retry, setRetry] = useState(false);
  const showFeedback = Boolean(progress && !retry);
  return (
    <>
      {showFeedback && progress ? (
        <>
          <p>
            <strong>{question.prompt}</strong>
          </p>
          <div role="status" className={styles.srOnly}>
            {progress.last === question.correct ? "判断正确" : "需要复核"}
          </div>
          <AnswerFeedback
            question={question}
            selected={progress.last}
            review={review}
          />
          <button
            type="button"
            onClick={() => {
              setAnswer(undefined);
              setRetry(true);
            }}
          >
            再练一次
          </button>
        </>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (answer === undefined || !ready) return;
            commit(answer);
            setRetry(false);
          }}
        >
          <Choices question={question} value={answer} onSelect={setAnswer} />
          <button
            className={styles.primary}
            disabled={answer === undefined || !ready}
          >
            检验判断
          </button>
        </form>
      )}
    </>
  );
}

function HandoffReview({
  writeUp,
  saved,
  save,
}: {
  writeUp: NonNullable<Course["simulation"]["stages"][number]["writeUp"]>;
  saved?: boolean[];
  save: (answers: boolean[]) => void;
}) {
  const [answers, setAnswers] = useState(
    saved?.map((value) => (value ? "yes" : "no")) ??
      writeUp.checklist.map(() => ""),
  );
  return (
    <>
      <fieldset className={styles.rubric}>
        <legend>对照记录逐项自评</legend>
        {writeUp.checklist.map((item, index) => (
          <label key={item}>
            {item}
            <select
              value={answers[index]}
              onChange={(event) => {
                const value = event.target.value;
                setAnswers((previous) =>
                  previous.map((answer, i) => (i === index ? value : answer)),
                );
              }}
            >
              <option value="">请选择</option>
              <option value="yes">已写清</option>
              <option value="no">待补充</option>
            </select>
          </label>
        ))}
      </fieldset>
      <button
        type="button"
        disabled={answers.some((answer) => !answer)}
        onClick={() => save(answers.map((answer) => answer === "yes"))}
      >
        保存自评
      </button>
      {saved && (
        <div className={styles.feedback} role="status">
          <p>
            已保存自评。{saved.filter((answer) => !answer).length} 项待补充。
          </p>
          <p>
            <strong>参考交接</strong> {writeUp.example}
          </p>
        </div>
      )}
    </>
  );
}

function Assessment({
  name,
  questions,
  draft,
  result,
  select,
  submit,
  review,
}: {
  name: string;
  questions: Question[];
  draft: Choice;
  result?: Choice;
  select: (question: string, answer: number) => void;
  submit: () => void;
  review: (card: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const question = questions[index];
  const count = questions.filter((q) => draft[q.id] !== undefined).length;
  if (result)
    return (
      <>
        <p role="status">
          <strong>
            {score(questions, result)} / {questions.length}
          </strong>{" "}
          道正确。提交记录已保存。
        </p>
        {questions.map((item, i) => (
          <details key={item.id} className={styles.detail}>
            <summary>
              {i + 1}. {item.prompt}{" "}
              {result[item.id] === item.correct ? "（正确）" : "（待回顾）"}
            </summary>
            <AnswerFeedback
              question={item}
              selected={result[item.id]}
              review={() => review(item.card)}
            />
          </details>
        ))}
      </>
    );
  return (
    <>
      <p>
        已答 {count} / {questions.length}。整卷提交后查看答案与解析。
      </p>
      <p className={styles.muted}>
        第 {index + 1} 题 / 共 {questions.length} 题
      </p>
      <Choices
        question={question}
        value={draft[question.id]}
        onSelect={(answer) => select(question.id, answer)}
      />
      <div className={styles.actions}>
        <button
          type="button"
          disabled={!index}
          onClick={() => {
            setIndex(index - 1);
            setConfirm(false);
          }}
        >
          上一题
        </button>
        <button
          type="button"
          disabled={index === questions.length - 1}
          onClick={() => {
            setIndex(index + 1);
            setConfirm(false);
          }}
        >
          下一题
        </button>
        <button
          type="button"
          className={styles.primary}
          disabled={count !== questions.length}
          onClick={() => setConfirm(true)}
        >
          提交{name}
        </button>
      </div>
      {confirm && (
        <div className={styles.feedback}>
          <p>确认提交本次答卷？系统将保留这份首次成绩。</p>
          <div className={styles.actions}>
            <button type="button" className={styles.primary} onClick={submit}>
              确认提交
            </button>
            <button type="button" onClick={() => setConfirm(false)}>
              继续检查
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function score(questions: Question[], answers: Choice) {
  return questions.filter((q) => answers[q.id] === q.correct).length;
}

function KnowledgeMap({ course }: { course: Course }) {
  return (
    <div className={styles.map}>
      {course.map.map((phase, index) => (
        <section key={phase.title}>
          <h3>{phase.title}</h3>
          <ol start={index === 0 ? 1 : course.map[0].steps.length + 1}>
            {phase.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

function TeachingCard({
  card,
  reference,
  anchors,
  coverage,
  collapseReferences,
}: {
  card: Card;
  reference: string;
  anchors: Record<number, string>;
  coverage: Course["coverage"];
  collapseReferences?: boolean;
}) {
  const references = (
    <div className={styles.actions}>
      {card.sections.map((section) => (
        <Link
          key={section}
          href={
            anchors[section] ? `${reference}#${anchors[section]}` : reference
          }
        >
          原文{" "}
          {coverage.find((entry) => entry.section === section)?.topic ??
            `第 ${section} 节`}
        </Link>
      ))}
    </div>
  );
  return (
    <>
      <p className={styles.muted}>{card.kind} / 30–90 秒</p>
      <p className={styles.lead}>{card.body}</p>
      {card.diagram && (
        <ol className={styles.diagram} aria-label="逻辑顺序">
          {card.diagram.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ol>
      )}
      {collapseReferences ? (
        <details>
          <summary>查阅相关原文章节</summary>
          {references}
        </details>
      ) : (
        references
      )}
    </>
  );
}

function Recall({ card }: { card: Card }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <>
      <p className={styles.lead}>{card.recall?.prompt}</p>
      <button
        type="button"
        aria-expanded={revealed}
        aria-controls="recall-answer"
        onClick={() => setRevealed(!revealed)}
      >
        {revealed ? "隐藏答案" : "翻转卡片"}
      </button>
      <p id="recall-answer" className={styles.feedback} hidden={!revealed}>
        {card.recall?.answer}
      </p>
    </>
  );
}

function CourseSummary({
  course,
  progress,
  review,
}: {
  course: Course;
  progress: Progress;
  review: (id: string) => void;
}) {
  const practice = [
    ...course.modules.flatMap((m) => m.checks),
    ...course.simulation.stages.map((s) => s.question),
  ];
  const first = practice.filter(
    (q) => progress.practice[q.id]?.first === q.correct,
  ).length;
  const post = progress.results.post ?? {};
  const diagnosis = [
    ...course.post.flatMap((q) =>
      post[q.id] !== q.correct ? [[q, post[q.id]] as const] : [],
    ),
    ...practice.flatMap((q) =>
      (!course.selfStudy || progress.practice[q.id]) &&
      progress.practice[q.id]?.first !== q.correct
        ? [[q, progress.practice[q.id]?.first] as const]
        : [],
    ),
  ];
  return (
    <>
      <p>
        {progress.completedAt ? "课程已完成。" : "课程进行中。"}{" "}
        当前结果记录课程内的判断表现。独立工作能力需要真实报告与现场证据另行评审。
      </p>
      <dl className={styles.metrics}>
        {course.pre.length > 0 && (
          <div>
            <dt>首次前测</dt>
            <dd>
              {score(course.pre, progress.results.pre ?? {})} /{" "}
              {course.pre.length}
            </dd>
          </div>
        )}
        <div>
          <dt>首次后测</dt>
          <dd>
            {score(course.post, post)} / {course.post.length}
          </dd>
        </div>
        <div>
          <dt>练习首次判断</dt>
          <dd>
            {first} /{" "}
            {course.selfStudy
              ? practice.filter((q) => progress.practice[q.id]).length
              : practice.length}
          </dd>
        </div>
      </dl>
      <h3>{course.inlineChecks ? "各模块首次练习" : "各模块后测表现"}</h3>
      <ul>
        {course.modules.map((m) => {
          const questions = course.inlineChecks
            ? m.checks
            : course.post.filter((q) => q.objective === m.objective);
          const correct = course.inlineChecks
            ? questions.filter(
                (q) => progress.practice[q.id]?.first === q.correct,
              ).length
            : score(questions, post);
          return (
            <li key={m.id}>
              {m.title}　
              {course.selfStudy &&
              !questions.some((q) => progress.practice[q.id])
                ? "未作答"
                : `${correct} / ${questions.length}`}
            </li>
          );
        })}
      </ul>
      <h3>建议回顾</h3>
      {diagnosis.length === 0 ? (
        <p>首次判断未发现错误选项。可以用下方知识地图复核自己的证据链。</p>
      ) : (
        <ul className={styles.gaps}>
          {diagnosis.map(([q, choice]) => (
            <li key={q.id}>
              <p>
                <strong>
                  {q.options[choice ?? -1]?.misconception ?? "证据判断"}
                </strong>
                　{q.prompt}（{q.id}）
              </p>
              <button type="button" onClick={() => review(q.card)}>
                回顾 {q.card}
              </button>
            </li>
          ))}
        </ul>
      )}
      <h3>把证据链带回工作</h3>
      <p>{course.simulation.closeout}</p>
      <KnowledgeMap course={course} />
    </>
  );
}

type Step =
  | { kind: "map" | "scenario" | "summary"; id: string; title: string }
  | { kind: "assessment"; id: "pre" | "post"; title: string }
  | {
      kind: "card" | "recall";
      id: string;
      title: string;
      group: string;
      card: Card;
    }
  | {
      kind: "check";
      id: string;
      title: string;
      group: string;
      question: Question;
    }
  | {
      kind: "case";
      id: string;
      title: string;
      stage: Course["simulation"]["stages"][number];
      index: number;
    };

function makeSteps(course: Course): Step[] {
  return [
    { kind: "map", id: "map", title: "知识地图" },
    ...(course.pre.length
      ? [{ kind: "assessment", id: "pre", title: "前测" } as const]
      : []),
    { kind: "scenario", id: "scenario", title: "工程情景" },
    ...course.modules.flatMap<Step>((m) => [
      ...m.cards.flatMap<Step>((card) => [
        { kind: "card", id: card.id, title: card.title, group: m.title, card },
        ...(card.recall
          ? [
              {
                kind: "recall",
                id: `${card.id}-recall`,
                title: "先回忆，再核对",
                group: m.title,
                card,
              } as const,
            ]
          : []),
      ]),
      ...m.checks
        .filter(
          (question) =>
            !course.inlineChecks ||
            !m.cards.some((card) => card.id === question.card),
        )
        .map(
          (question) =>
            ({
              kind: "check",
              id: question.id,
              title: "随堂测验",
              group: m.title,
              question,
            }) as const,
        ),
    ]),
    ...course.simulation.stages.map(
      (stage, index) =>
        ({
          kind: "case",
          id: stage.question.id,
          title: stage.title,
          stage,
          index,
        }) as const,
    ),
    { kind: "assessment", id: "post", title: "后测" },
    { kind: "summary", id: "summary", title: "学习总结" },
  ];
}

export function CoursePlayer({
  course,
  activityTarget,
  storageKey,
  reference,
  anchors,
}: {
  course: Course;
  activityTarget: string;
  storageKey: string;
  reference: string;
  anchors: Record<number, string>;
}) {
  const progress = useCourseProgress(storageKey);
  const selfStudy = course.selfStudy === true;
  const [returnTo, setReturnTo] = useState<string>();
  const [resumeFrom, setResumeFrom] = useState<string>();
  const heading = useRef<HTMLHeadingElement>(null);
  const steps = makeSteps(course);
  const caseQuestions = course.simulation.stages.map((s) => s.question);
  const done = selfStudy
    ? caseQuestions.every((q) => progress.selfReviews?.[q.id])
    : caseQuestions.every((q) => progress.practice[q.id]);
  function availablePosition(id: string) {
    if (!selfStudy) return id;
    if (!done && (id === "post" || id === "summary"))
      return caseQuestions[0].id;
    return steps.some((item) => item.id === id) ? id : caseQuestions[0].id;
  }
  const index = Math.max(
    0,
    steps.findIndex((item) => item.id === availablePosition(progress.step)),
  );
  const step = steps[index];

  function update(change: (state: Progress) => Progress) {
    let newlyCompleted = false;
    updateCourseProgress(storageKey, (state) => {
      const next = change(state);
      newlyCompleted = !isComplete(state) && isComplete(next);
      return next;
    });
    if (newlyCompleted)
      sendCenterActivity("course-complete", activityTarget, course.version);
  }

  function go(id: string, completedCard?: string) {
    update((state) => ({
      ...state,
      step: id,
      lastStep: selfStudy && id !== "map" ? id : state.lastStep,
      completedCards:
        completedCard && !state.completedCards?.includes(completedCard)
          ? [...(state.completedCards ?? []), completedCard]
          : state.completedCards,
      visited: state.visited.includes(id)
        ? state.visited
        : [...state.visited, id],
    }));
    requestAnimationFrame(() => heading.current?.focus());
  }

  function review(card: string) {
    setReturnTo(step.id);
    go(card);
  }

  function practice(question: Question, answer: number) {
    update((state) => {
      const previous = state.practice[question.id];
      return {
        ...state,
        practice: {
          ...state.practice,
          [question.id]: {
            first: previous?.first ?? answer,
            last: answer,
            attempts: (previous?.attempts ?? 0) + 1,
          },
        },
      };
    });
  }

  const moduleChecks = course.modules.flatMap((m) => m.checks);
  const hasPre = course.pre.length > 0;
  const canStudy = !hasPre || Boolean(progress.results.pre);
  const checksOnCard =
    course.inlineChecks && step.kind === "card"
      ? moduleChecks.filter((question) => question.card === step.card.id)
      : [];
  const requiredCards = course.modules.flatMap((module) => module.cards);
  function completedCardCount(state: Progress) {
    return requiredCards.filter(
      (card) =>
        state.completedCards?.includes(card.id) ||
        moduleChecks.some(
          (question) =>
            question.card === card.id && state.practice[question.id],
        ),
    ).length;
  }
  function isComplete(state: Progress) {
    if (!state.results.post) return false;
    if (!selfStudy) return caseQuestions.every((q) => state.practice[q.id]);
    return (
      caseQuestions.every((q) => state.selfReviews?.[q.id]) &&
      completedCardCount(state) === requiredCards.length
    );
  }
  const completedLessons = completedCardCount(progress);
  const prerequisite =
    selfStudy || moduleChecks.every((q) => progress.practice[q.id]);
  const courseCompleted = isComplete(progress);
  const progressValue = selfStudy
    ? completedLessons +
      Number(done) +
      Number(done && Boolean(progress.results.post))
    : progress.visited.length;
  const progressTotal = selfStudy ? requiredCards.length + 2 : steps.length;
  const position =
    progress.lastStep ?? progress.visited.findLast((id) => id !== "map");
  const savedPosition =
    selfStudy && position ? availablePosition(position) : resumeFrom;
  const mapLinks = [
    { id: "map", title: "知识地图", enabled: true },
    ...(hasPre ? [{ id: "pre", title: "前测", enabled: true }] : []),
    {
      id: "scenario",
      title: "工程情景",
      enabled: canStudy,
    },
    ...course.modules.map((m, index) => ({
      id: m.cards[0].id,
      title: m.title,
      enabled:
        canStudy &&
        (selfStudy ||
          !course.inlineChecks ||
          course.modules
            .slice(0, index)
            .every((previous) =>
              previous.checks.every(
                (question) => progress.practice[question.id],
              ),
            )),
    })),
    {
      id: caseQuestions[0].id,
      title: "案例模拟",
      enabled: canStudy && prerequisite,
    },
    { id: "post", title: "后测", enabled: done },
    {
      id: "summary",
      title: "学习总结",
      enabled: Boolean(progress.results.post) && (!selfStudy || done),
    },
  ];
  const next = steps[index + 1];
  const advancing =
    Boolean(next) &&
    (selfStudy ||
      checksOnCard.every((question) => progress.practice[question.id])) &&
    (step.kind !== "assessment" || Boolean(progress.results[step.id])) &&
    (step.kind !== "check" || Boolean(progress.practice[step.question.id])) &&
    (step.kind !== "case" ||
      (selfStudy
        ? done
        : Boolean(progress.practice[step.stage.question.id]))) &&
    (next?.kind !== "case" || prerequisite) &&
    (next?.id !== "post" || done);
  const title = step.kind === "map" ? course.title : step.title;
  const writeUp = step.kind === "case" ? step.stage.writeUp : undefined;
  const draft = progress.writeUps?.[step.id] ?? "";
  const [openReviewFor, setOpenReviewFor] = useState<string>();
  const savedReview = progress.selfReviews?.[step.id];

  return (
    <>
      <div className={styles.frame}>
        <aside className={styles.sidebar}>
          <p className={styles.courseName}>{course.title}</p>
          <p className={styles.muted}>{course.minutes}</p>
          <label htmlFor="learning-progress">
            {selfStudy ? "已完成" : "已到达"} {progressValue} / {progressTotal}{" "}
            {selfStudy ? "项" : "步"}
          </label>
          <progress
            id="learning-progress"
            value={progressValue}
            max={progressTotal}
          />
          <nav aria-label="课程导航">
            {mapLinks.map((item) => (
              <button
                type="button"
                key={item.id}
                disabled={!item.enabled}
                aria-current={step.id === item.id ? "step" : undefined}
                onClick={() => {
                  if (item.id === "map" && step.id !== "map")
                    setResumeFrom(step.id);
                  go(item.id);
                }}
              >
                {item.title}
              </button>
            ))}
          </nav>
        </aside>
        <section className={styles.panel} aria-labelledby="course-step-title">
          <p className={styles.muted}>
            {"group" in step
              ? step.group
              : step.kind === "case"
                ? caseQuestions.length > 1
                  ? `${course.simulation.title} / 阶段 ${step.index + 1} / ${caseQuestions.length}`
                  : course.simulation.title
                : step.kind === "map"
                  ? "知识地图"
                  : `课程第 ${index + 1} 步 / 共 ${steps.length} 步`}
          </p>
          <h1 id="course-step-title" ref={heading} tabIndex={-1}>
            {title}
          </h1>
          <div key={step.id} className={styles.task}>
            {step.kind === "map" && (
              <>
                <p className={styles.lead}>{course.intro}</p>
                <button
                  type="button"
                  className={styles.primary}
                  onClick={() =>
                    go(savedPosition ?? (hasPre ? "pre" : "scenario"))
                  }
                >
                  {savedPosition
                    ? selfStudy
                      ? "继续学习"
                      : "返回学习位置"
                    : !hasPre
                      ? "开始学习"
                      : progress.results.pre
                        ? "查看前测"
                        : "开始前测"}
                </button>
                <KnowledgeMap course={course} />
                <h2>学完后你可以</h2>
                <ul>
                  {course.modules.map((m) => (
                    <li key={m.id}>{m.behavior}</li>
                  ))}
                </ul>
                <p className={styles.muted}>
                  {isVolatile(storageKey)
                    ? "浏览器储存受限，进度仅保留在当前页面。"
                    : "学习进度保存于当前账号和浏览器。"}
                </p>
              </>
            )}
            {step.kind === "scenario" && (
              <>
                <p className={styles.muted}>教学模拟</p>
                <p className={styles.lead}>{course.scenario}</p>
                <p>
                  {course.scenarioInstruction ??
                    "先写下调查起点和关闭前所需证据。完成各模块后，再用案例逐步检验你的判断。"}
                </p>
              </>
            )}
            {step.kind === "card" && (
              <>
                <TeachingCard
                  card={step.card}
                  reference={reference}
                  anchors={anchors}
                  coverage={course.coverage}
                  collapseReferences={course.inlineChecks}
                />
                {checksOnCard.map((question) => (
                  <PracticeQuestion
                    key={question.id}
                    question={question}
                    progress={progress.practice[question.id]}
                    commit={(answer) => practice(question, answer)}
                  />
                ))}
              </>
            )}
            {step.kind === "recall" && <Recall card={step.card} />}
            {step.kind === "check" && (
              <PracticeQuestion
                question={step.question}
                progress={progress.practice[step.question.id]}
                commit={(answer) => practice(step.question, answer)}
                review={() => review(step.question.card)}
              />
            )}
            {step.kind === "case" && (
              <>
                <p className={styles.muted}>教学模拟数据</p>
                <p>{step.stage.evidence}</p>
                {step.stage.table && (
                  <div
                    className={`${styles.tableWrap} ${styles.evidenceTable}`}
                    role="region"
                    aria-label={step.stage.table.label ?? "受控试验数据"}
                    tabIndex={0}
                  >
                    <table>
                      <thead>
                        <tr>
                          {step.stage.table.headers.map((cell) => (
                            <th scope="col" key={cell}>
                              {cell}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {step.stage.table.rows.map(([label, ...cells]) => (
                          <tr key={label}>
                            <th scope="row">{label}</th>
                            {cells.map((cell, i) => (
                              <td key={i}>{cell}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {writeUp && (
                  <div className={styles.writeUp}>
                    <label htmlFor="case-write-up">{writeUp.prompt}</label>
                    <p className={styles.muted} id="case-write-up-help">
                      {selfStudy
                        ? "草稿自动保存在当前浏览器。先写交接，再按记录逐项自评。"
                        : "请使用本案例的教学数据。草稿随学习进度保存，提交判断后可对照范例自评。"}
                    </p>
                    {writeUp.criteria && (
                      <ul>
                        {writeUp.criteria.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    )}
                    <textarea
                      id="case-write-up"
                      aria-describedby="case-write-up-help"
                      value={draft}
                      rows={5}
                      maxLength={1200}
                      onChange={(event) => {
                        const value = event.target.value;
                        update((state) => {
                          const selfReviews = { ...state.selfReviews };
                          delete selfReviews[step.id];
                          return {
                            ...state,
                            selfReviews,
                            writeUps: { ...state.writeUps, [step.id]: value },
                          };
                        });
                        setOpenReviewFor(undefined);
                      }}
                    />
                    {selfStudy &&
                      draft.trim() &&
                      (savedReview || openReviewFor === step.id ? (
                        <HandoffReview
                          writeUp={writeUp}
                          saved={savedReview}
                          save={(answers) =>
                            update((state) => ({
                              ...state,
                              selfReviews: {
                                ...state.selfReviews,
                                [step.id]: answers,
                              },
                            }))
                          }
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => setOpenReviewFor(step.id)}
                        >
                          开始自评
                        </button>
                      ))}
                    {!selfStudy && progress.practice[step.id] && (
                      <div className={styles.feedback}>
                        <h3>对照自评</h3>
                        <ul>
                          {writeUp.checklist.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                        <p>
                          <strong>范例</strong> {writeUp.example}
                        </p>
                      </div>
                    )}
                  </div>
                )}
                <PracticeQuestion
                  question={step.stage.question}
                  progress={progress.practice[step.stage.question.id]}
                  ready={selfStudy || !writeUp || draft.trim().length > 0}
                  commit={(answer) => practice(step.stage.question, answer)}
                  review={() => review(step.stage.question.card)}
                />
              </>
            )}
            {step.kind === "assessment" && (
              <Assessment
                name={step.title}
                questions={course[step.id]}
                draft={progress.drafts[step.id]}
                result={progress.results[step.id]}
                review={review}
                select={(question, answer) =>
                  update((state) =>
                    state.results[step.id]
                      ? state
                      : {
                          ...state,
                          drafts: {
                            ...state.drafts,
                            [step.id]: {
                              ...state.drafts[step.id],
                              [question]: answer,
                            },
                          },
                        },
                  )
                }
                submit={() =>
                  update((state) => {
                    if (
                      state.results[step.id] ||
                      !course[step.id].every(
                        (q) => state.drafts[step.id][q.id] !== undefined,
                      )
                    )
                      return state;
                    return {
                      ...state,
                      results: {
                        ...state.results,
                        [step.id]: state.drafts[step.id],
                      },
                      completedAt:
                        step.id === "post"
                          ? new Date().toISOString()
                          : state.completedAt,
                    };
                  })
                }
              />
            )}
            {step.kind === "summary" && (
              <CourseSummary
                course={course}
                progress={{
                  ...progress,
                  completedAt:
                    selfStudy && !courseCompleted
                      ? undefined
                      : progress.completedAt,
                }}
                review={review}
              />
            )}
          </div>
          {step.kind !== "map" && (
            <nav className={styles.stepNav} aria-label="步骤导航">
              <button
                type="button"
                disabled={!index}
                onClick={() => go(steps[index - 1].id)}
              >
                上一步
              </button>
              {returnTo && step.id !== returnTo && (
                <button
                  type="button"
                  onClick={() => {
                    go(returnTo);
                    setReturnTo(undefined);
                  }}
                >
                  返回题目
                </button>
              )}
              {next && (
                <button
                  type="button"
                  className={styles.primary}
                  disabled={!advancing}
                  onClick={() =>
                    go(
                      next.id,
                      selfStudy && step.kind === "card"
                        ? step.card.id
                        : undefined,
                    )
                  }
                >
                  {next.kind === "case"
                    ? "进入案例阶段"
                    : next.kind === "summary"
                      ? "查看学习总结"
                      : "下一步"}
                </button>
              )}
            </nav>
          )}
          {selfStudy && step.kind === "card" && (
            <p className={styles.muted}>随堂题可选。点击下一步记录本节完成。</p>
          )}
          {next?.kind === "case" && !prerequisite && (
            <p className={styles.muted}>先完成各模块的随堂测验，再进入案例。</p>
          )}
        </section>
      </div>
    </>
  );
}
