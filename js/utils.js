/**
 * utils.js - 成績計算と留年リスク判定のロジック
 *
 * GPA（Grade Point Average）= 成績の平均点
 * 大学では通常、秀(S)=4.0, 優(A)=3.0, 良(B)=2.0, 可(C)=1.0, 不可(F)=0.0
 */

// 成績文字 → GPA点数の変換表
const GRADE_POINTS = {
  S: 4.0,
  A: 3.0,
  B: 2.0,
  C: 1.0,
  F: 0.0,
  pending: null, // 履修中はGPA計算に含めない
};

/**
 * 累積GPAを計算する
 * @param {Array} courses - 科目の配列
 * @returns {number} GPA（小数第2位まで）
 */
function calculateGPA(courses) {
  // 成績が確定している科目だけを対象にする
  const completed = courses.filter((c) => c.grade !== "pending");

  if (completed.length === 0) return 0;

  let totalPoints = 0;
  let totalCredits = 0;

  for (const course of completed) {
    const points = GRADE_POINTS[course.grade];
    if (points !== null) {
      totalPoints += points * course.credits;
      totalCredits += course.credits;
    }
  }

  if (totalCredits === 0) return 0;
  return Math.round((totalPoints / totalCredits) * 100) / 100;
}

/**
 * 取得単位数を計算する（不可・履修中以外の、確定した単位の合計）
 * @param {Array} courses
 * @returns {number}
 */
function calculateEarnedCredits(courses) {
  return courses
    .filter((c) => c.grade !== "pending" && c.grade !== "F")
    .reduce((sum, c) => sum + c.credits, 0);
}

/**
 * 履修中単位数を計算する（成績が「履修中（未確定）」の科目の合計）
 * @param {Array} courses
 * @returns {number}
 */
function calculatePendingCredits(courses) {
  return courses
    .filter((c) => c.grade === "pending")
    .reduce((sum, c) => sum + c.credits, 0);
}

/**
 * 修得単位予想を計算する（取得確定分 ＋ 履修中単位数）
 * ダッシュボードの「修得単位予想」カードに表示する値
 * @param {Array} courses
 * @returns {number}
 */
function calculateProjectedCredits(courses) {
  return calculateEarnedCredits(courses) + calculatePendingCredits(courses);
}

/**
 * 進級目安不足のアラート文を生成する
 * @param {number} creditShortage - 進級目安 - 取得単位数
 * @param {number} pendingCredits - 履修中単位数
 * @param {number} projectedPromotionShortage - 進級目安 - 見込み単位数
 * @returns {string}
 */
function buildPromotionShortageAlertText(
  creditShortage,
  pendingCredits,
  projectedPromotionShortage
) {
  let text = `進級目安まであと${creditShortage}単位不足しています。`;

  if (pendingCredits > 0) {
    if (projectedPromotionShortage > 0) {
      text += `（現在履修中の科目をすべて取得できれば、あと${projectedPromotionShortage}単位で目安を達成します）`;
    } else {
      text += `（現在履修中の科目をすべて取得できれば、目安を達成します）`;
    }
  } else {
    text += `夏期・冬期講習や追加履修を検討してください。`;
  }

  return text;
}

/**
 * 不合格科目の数を数える
 * @param {Array} courses
 * @returns {number}
 */
function countFailedCourses(courses) {
  return courses.filter((c) => c.grade === "F").length;
}

/**
 * 学期ごとの単位数とGPAを集計
 * @param {Array} courses
 * @returns {Object} { "2024年前期": { credits, gpa }, ... }
 */
function groupBySemester(courses) {
  const groups = {};

  for (const course of courses) {
    if (!groups[course.semester]) {
      groups[course.semester] = [];
    }
    groups[course.semester].push(course);
  }

  const result = {};
  for (const [semester, semesterCourses] of Object.entries(groups)) {
    result[semester] = {
      credits: calculateEarnedCredits(semesterCourses),
      gpa: calculateGPA(semesterCourses),
      total: semesterCourses.length,
    };
  }

  return result;
}

/**
 * 留年リスクを総合判定する
 * @param {Object} settings - ユーザー設定
 * @param {Array} courses - 科目一覧
 * @returns {Object} { level, title, message, alerts }
 */
function assessRisk(settings, courses) {
  const gpa = calculateGPA(courses);
  const earnedCredits = calculateEarnedCredits(courses);
  const pendingCredits = calculatePendingCredits(courses);
  const projectedCredits = calculateProjectedCredits(courses);
  const failedCount = countFailedCourses(courses);
  const currentYear = parseInt(settings.currentYear, 10);
  const creditsPerYear = parseInt(settings.creditsPerYear, 10);
  // 卒業必要単位数（進捗バーの100%基準。進級目安の31単位とは別）
  const graduationCredits = parseInt(settings.totalCredits, 10);
  const totalRequired = graduationCredits;
  const minGpa = parseFloat(settings.minGpa);
  const studyYears = parseInt(settings.studyYears, 10);

  const alerts = [];

  // 進級に必要な目安単位数（学年 × 年間標準単位）
  const promotionTarget = currentYear * creditsPerYear;
  const creditShortage = promotionTarget - earnedCredits;
  const projectedPromotionShortage = promotionTarget - projectedCredits;

  // 卒業までに残り何単位必要か
  const remainingCredits = totalRequired - earnedCredits;
  const remainingYears = studyYears - currentYear + 1;
  const creditsPerRemainingYear =
    remainingYears > 0 ? Math.ceil(remainingCredits / remainingYears) : remainingCredits;

  // --- アラート生成 ---

  // GPAが留年ラインを下回っている
  if (gpa > 0 && gpa < minGpa) {
    alerts.push({
      type: "danger",
      text: `GPAが${minGpa}を下回っています（現在: ${gpa}）。成績改善が急務です。`,
    });
  }

  // 不合格科目がある
  if (failedCount > 0) {
    alerts.push({
      type: "warning",
      text: `不合格科目が${failedCount}件あります。再履修を計画しましょう。`,
    });
  }

  // 単位が学年の目安より少ない
  if (creditShortage > 0) {
    alerts.push({
      type: "warning",
      text: buildPromotionShortageAlertText(
        creditShortage,
        pendingCredits,
        projectedPromotionShortage
      ),
    });
  }

  // 卒業までのペースが厳しい
  if (remainingCredits > 0 && creditsPerRemainingYear > creditsPerYear + 5) {
    alerts.push({
      type: "warning",
      text: `卒業まで毎年約${creditsPerRemainingYear}単位が必要です。履修計画の見直しをおすすめします。`,
    });
  }

  // 4年目なのに卒業単位に届いていない
  if (currentYear >= studyYears && remainingCredits > 0) {
    alerts.push({
      type: "danger",
      text: `卒業予定年ですが、あと${remainingCredits}単位不足しています。留年の可能性があります。`,
    });
  }

  // すべて順調
  if (alerts.length === 0) {
    if (courses.length === 0) {
      alerts.push({
        type: "info",
        text: "科目を登録すると、ここにアドバイスが表示されます。",
      });
    } else {
      alerts.push({
        type: "success",
        text: "現在のところ、進級・卒業に問題はありません。この調子で頑張りましょう！",
      });
    }
  }

  // --- 総合リスクレベル判定 ---
  let level = "safe";
  let title = "安全";
  let message = "順調に進んでいます！";

  const hasDanger = alerts.some((a) => a.type === "danger");
  const hasWarning = alerts.some((a) => a.type === "warning");

  if (hasDanger) {
    level = "danger";
    title = "危険";
    message = "留年のリスクがあります。すぐに対策を取りましょう。";
  } else if (hasWarning) {
    level = "warning";
    title = "注意";
    message = "いくつか改善点があります。計画を見直しましょう。";
  }

  // 卒業予定年を計算
  const enrollmentYear = parseInt(settings.enrollmentYear, 10);
  let gradYear = enrollmentYear + studyYears;
  if (remainingCredits > 0 && currentYear >= studyYears) {
    // 既に卒業予定年を過ぎている、または単位不足で留年見込み
    const extraYears = Math.ceil(remainingCredits / creditsPerYear);
    gradYear = enrollmentYear + studyYears + extraYears - 1;
  }

  // 進捗バー：分母は必ず卒業必要単位数（graduationCredits）
  const progressBar = calculateProgressBarSegments(
    earnedCredits,
    pendingCredits,
    graduationCredits
  );

  return {
    level,
    title,
    message,
    alerts,
    gpa,
    earnedCredits,
    pendingCredits,
    projectedCredits,
    failedCount,
    promotionTarget,
    expectedCredits: promotionTarget, // 後方互換のため残す
    remainingCredits,
    projectedPromotionShortage,
    gradYear,
    graduationCredits: progressBar.graduationCredits,
    progressPercent: progressBar.projectedPercent,
    earnedPercent: progressBar.earnedPercent,
    pendingPercent: progressBar.pendingPercent,
    projectedPercent: progressBar.projectedPercent,
    earnedBarWidth: progressBar.earnedBarWidth,
    pendingBarWidth: progressBar.pendingBarWidth,
    progressFlex: progressBar.flexWeights,
  };
}

/**
 * 卒業必要単位数を100%とした進捗バーの幅・表示率を計算する
 * @param {number} earnedCredits - 取得単位数
 * @param {number} pendingCredits - 履修中単位数
 * @param {number} graduationCredits - 卒業必要単位数
 * @returns {Object}
 */
function calculateProgressBarSegments(
  earnedCredits,
  pendingCredits,
  graduationCredits
) {
  const total = Number(graduationCredits);
  if (!total || total <= 0) {
    return {
      graduationCredits: 0,
      earnedBarWidth: 0,
      pendingBarWidth: 0,
      earnedPercent: 0,
      pendingPercent: 0,
      projectedPercent: 0,
      flexWeights: { earned: 0, pending: 0, remainder: 0 },
    };
  }

  // width（%）= (単位数 / 卒業必要単位数) * 100
  const earnedBarWidth = Math.min(100, (earnedCredits / total) * 100);
  const pendingBarWidth = Math.min(
    100 - earnedBarWidth,
    (pendingCredits / total) * 100
  );
  const projectedBarWidth = Math.min(100, earnedBarWidth + pendingBarWidth);

  // flex-grow の比率でも同じ基準を使い、視覚的な長さを単位数比例で表現
  const accounted = earnedCredits + pendingCredits;
  let flexEarned = earnedCredits;
  let flexPending = pendingCredits;
  let flexRemainder = Math.max(0, total - accounted);

  // 登録単位が卒業必要単位を超えた場合はバー内で比例縮小
  if (accounted > total) {
    flexEarned = (earnedCredits / accounted) * total;
    flexPending = (pendingCredits / accounted) * total;
    flexRemainder = 0;
  }

  return {
    graduationCredits: total,
    earnedBarWidth,
    pendingBarWidth,
    earnedPercent: Math.round(earnedBarWidth),
    pendingPercent: Math.round(pendingBarWidth),
    // 見込み単位を含めた全体の進捗率（%表示用）
    projectedPercent: Math.round(projectedBarWidth),
    flexWeights: {
      earned: flexEarned,
      pending: flexPending,
      remainder: flexRemainder,
    },
  };
}

/**
 * 学期の選択肢を生成（入学年度から現在+2年まで）
 * @param {number} enrollmentYear
 * @returns {Array<string>}
 */
function generateSemesterOptions(enrollmentYear) {
  const options = [];
  const currentYear = new Date().getFullYear();
  const endYear = currentYear + 2;

  for (let year = enrollmentYear; year <= endYear; year++) {
    options.push(`${year}年前期`);
    options.push(`${year}年後期`);
  }

  return options;
}
