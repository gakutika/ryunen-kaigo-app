/**
 * app.js - メインアプリケーション
 * 画面の表示更新とユーザー操作の処理を担当
 */

// ===== 状態管理 =====
let appData = loadData();

// ===== 初期化 =====
document.addEventListener("DOMContentLoaded", () => {
  initNavigation();
  initSettingsForm();
  initCourseForm();
  refreshAll();
});

// ===== タブ切り替え =====
function initNavigation() {
  const buttons = document.querySelectorAll(".nav-btn");
  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      // ボタンの active クラスを切り替え
      buttons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");

      // タブの表示を切り替え
      const tabId = btn.dataset.tab;
      document.querySelectorAll(".tab").forEach((tab) => {
        tab.classList.remove("active");
      });
      document.getElementById(`tab-${tabId}`).classList.add("active");
    });
  });
}

// ===== 設定フォーム =====
function initSettingsForm() {
  const form = document.getElementById("settings-form");
  const s = appData.settings;

  // フォームに現在の値をセット
  document.getElementById("setting-name").value = s.name || "";
  document.getElementById("setting-enrollment").value = s.enrollmentYear;
  document.getElementById("setting-current-year").value = s.currentYear;
  document.getElementById("setting-total-credits").value = s.totalCredits;
  document.getElementById("setting-credits-per-year").value = s.creditsPerYear;
  document.getElementById("setting-min-gpa").value = s.minGpa;
  document.getElementById("setting-study-years").value = s.studyYears;

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    appData.settings = {
      name: document.getElementById("setting-name").value,
      enrollmentYear: parseInt(document.getElementById("setting-enrollment").value, 10),
      currentYear: parseInt(document.getElementById("setting-current-year").value, 10),
      totalCredits: parseInt(document.getElementById("setting-total-credits").value, 10),
      creditsPerYear: parseInt(document.getElementById("setting-credits-per-year").value, 10),
      minGpa: parseFloat(document.getElementById("setting-min-gpa").value),
      studyYears: parseInt(document.getElementById("setting-study-years").value, 10),
    };
    saveData(appData.settings, appData.courses);
    refreshAll();
    alert("設定を保存しました！");
  });

  // 全データリセット
  document.getElementById("btn-reset-data").addEventListener("click", () => {
    if (confirm("すべてのデータを削除します。本当によろしいですか？")) {
      resetData();
      appData = loadData();
      initSettingsForm();
      refreshAll();
      alert("データをリセットしました。");
    }
  });
}

// ===== 科目フォーム =====
function initCourseForm() {
  const form = document.getElementById("course-form");
  const addBtn = document.getElementById("btn-add-course");
  const cancelBtn = document.getElementById("btn-cancel-course");

  // 学期の選択肢を生成
  updateSemesterOptions();

  addBtn.addEventListener("click", () => {
    form.classList.remove("hidden");
    document.getElementById("form-title").textContent = "科目を追加";
    document.getElementById("course-id").value = "";
    form.reset();
    document.getElementById("course-credits").value = 2;
    // 新規追加時は「履修中（未確定）」をデフォルトにする
    document.getElementById("course-grade").value = "pending";
    updateSemesterOptions();
  });

  cancelBtn.addEventListener("click", () => {
    form.classList.add("hidden");
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();

    const course = {
      id: document.getElementById("course-id").value || Date.now().toString(),
      name: document.getElementById("course-name").value,
      credits: parseInt(document.getElementById("course-credits").value, 10),
      semester: document.getElementById("course-semester").value,
      grade: document.getElementById("course-grade").value,
      type: document.getElementById("course-type").value,
    };

    const existingIndex = appData.courses.findIndex((c) => c.id === course.id);
    if (existingIndex >= 0) {
      // 既存科目の更新
      appData.courses[existingIndex] = course;
    } else {
      // 新規追加
      appData.courses.push(course);
    }

    saveData(appData.settings, appData.courses);
    form.classList.add("hidden");
    refreshAll();
  });
}

/** 学期のプルダウンを更新 */
function updateSemesterOptions() {
  const select = document.getElementById("course-semester");
  const options = generateSemesterOptions(appData.settings.enrollmentYear);
  select.innerHTML = options
    .map((opt) => `<option value="${opt}">${opt}</option>`)
    .join("");
}

// ===== 画面の更新 =====
function refreshAll() {
  updateDashboard();
  updateCourseList();
}

/** ダッシュボードを更新 */
function updateDashboard() {
  const { settings, courses } = appData;
  const risk = assessRisk(settings, courses);

  // リスクバナー
  const banner = document.getElementById("risk-banner");
  banner.className = `risk-banner ${risk.level}`;
  const icons = { safe: "✅", warning: "⚠️", danger: "🚨" };
  document.querySelector(".risk-icon").textContent = icons[risk.level];
  document.getElementById("risk-title").textContent = risk.title;
  document.getElementById("risk-message").textContent = risk.message;

  // 統計カード
  document.getElementById("stat-gpa").textContent =
    risk.gpa > 0 ? risk.gpa.toFixed(2) : "-";
  document.getElementById("stat-gpa-line").textContent = settings.minGpa;
  document.getElementById("stat-credits").textContent = risk.earnedCredits;
  document.getElementById("stat-required").textContent = settings.totalCredits;
  // 修得単位予想 = 確定分 ＋ 履修中（未確定）分
  document.getElementById("stat-projected").textContent = risk.projectedCredits;
  document.getElementById("stat-year").textContent = `${settings.currentYear}年`;
  document.getElementById("stat-grad-year").textContent = `${risk.gradYear}年`;
  document.getElementById("stat-failed").textContent = risk.failedCount;

  // プログレスバー（分母は卒業必要単位数 = graduationCredits）
  const graduationCredits = risk.graduationCredits;
  const { earned, pending, remainder } = risk.progressFlex;

  // 右端の%は見込み単位を含めた全体進捗率
  document.getElementById("progress-percent").textContent =
    `${risk.projectedPercent}%`;

  const fillEarned = document.getElementById("progress-fill");
  const fillPending = document.getElementById("progress-fill-pending");
  const fillSpacer = document.getElementById("progress-spacer");

  // flex-grow で単位数比例の長さにする（124単位中4単位なら約3.2%の長さ）
  fillEarned.style.flex = `${earned} 0 0`;
  fillEarned.style.width = "";
  fillPending.style.flex = `${pending} 0 0`;
  fillPending.style.width = "";
  fillPending.style.display = risk.pendingCredits > 0 ? "block" : "none";
  fillSpacer.style.flex = `${remainder} 0 0`;

  // バーの角丸を、確定分と見込み分の有無に合わせて調整
  fillEarned.style.borderRadius =
    risk.pendingBarWidth > 0 ? "12px 0 0 12px" : "12px";
  fillPending.style.borderRadius =
    risk.earnedBarWidth > 0 ? "0 12px 12px 0" : "12px";

  // 進級目安マーカー（卒業必要単位数に対する位置）
  const markerPercent = Math.min(
    100,
    Math.round((risk.promotionTarget / graduationCredits) * 100)
  );
  document.getElementById("progress-marker").style.left = `${markerPercent}%`;

  // 進捗バー下のテキスト（見込み単位の情報を含む）
  const remaining = risk.remainingCredits;
  let progressNote =
    remaining > 0
      ? `卒業まであと ${remaining} 単位が必要です（進級目安: ${risk.promotionTarget} 単位）`
      : "卒業必要単位数を満たしています！";

  if (risk.pendingCredits > 0) {
    if (risk.projectedPromotionShortage > 0) {
      progressNote += `（履修中の${risk.pendingCredits}単位を含めると、進級目安まであと${risk.projectedPromotionShortage}単位）`;
    } else {
      progressNote += `（履修中の${risk.pendingCredits}単位を含めると、進級目安を満たします）`;
    }
  }
  document.getElementById("progress-note").textContent = progressNote;

  // アラート一覧
  const alertsList = document.getElementById("alerts-list");
  alertsList.innerHTML = risk.alerts
    .map((a) => `<li class="alert-item ${a.type}">${a.text}</li>`)
    .join("");

  // 学期別チャート
  updateSemesterChart(courses);
}

/** 学期別の成績チャートを描画 */
function updateSemesterChart(courses) {
  const container = document.getElementById("semester-chart");
  const grouped = groupBySemester(courses);
  const semesters = Object.keys(grouped).sort();

  if (semesters.length === 0) {
    container.innerHTML =
      '<p style="color: var(--text-muted);">科目を登録すると、学期別の成績が表示されます。</p>';
    return;
  }

  const maxCredits = Math.max(...semesters.map((s) => grouped[s].credits), 1);

  container.innerHTML = semesters
    .map((sem) => {
      const data = grouped[sem];
      const barWidth = Math.round((data.credits / maxCredits) * 100);
      return `
        <div class="semester-row">
          <span>${sem}</span>
          <div class="semester-bar-bg">
            <div class="semester-bar-fill" style="width: ${barWidth}%"></div>
          </div>
          <span>${data.credits}単位</span>
          <span>GPA ${data.gpa > 0 ? data.gpa.toFixed(1) : "-"}</span>
        </div>
      `;
    })
    .join("");
}

/** 科目一覧テーブルを更新 */
function updateCourseList() {
  const tbody = document.getElementById("course-list");
  const { courses } = appData;

  if (courses.length === 0) {
    tbody.innerHTML = `
      <tr class="empty-row">
        <td colspan="6">まだ科目が登録されていません。「＋ 科目を追加」から登録してください。</td>
      </tr>`;
    return;
  }

  // 学期の新しい順にソート
  const sorted = [...courses].sort((a, b) =>
    b.semester.localeCompare(a.semester)
  );

  tbody.innerHTML = sorted
    .map(
      (c) => `
    <tr>
      <td>${escapeHtml(c.name)}</td>
      <td>${escapeHtml(c.semester)}</td>
      <td>${c.credits}</td>
      <td><span class="grade-badge ${c.grade}">${gradeLabel(c.grade)}</span></td>
      <td>${c.type === "required" ? "必修" : "選択"}</td>
      <td>
        <button class="btn btn-secondary btn-small" onclick="editCourse('${c.id}')">編集</button>
        <button class="btn btn-danger btn-small" onclick="deleteCourse('${c.id}')">削除</button>
      </td>
    </tr>
  `
    )
    .join("");
}

/** 成績の表示ラベル */
function gradeLabel(grade) {
  const labels = {
    S: "S（秀）",
    A: "A（優）",
    B: "B（良）",
    C: "C（可）",
    F: "F（不可）",
    pending: "履修中（未確定）",
  };
  return labels[grade] || grade;
}

/** HTMLエスケープ（XSS対策） */
function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

// ===== 科目の編集・削除（グローバル関数） =====
function editCourse(id) {
  const course = appData.courses.find((c) => c.id === id);
  if (!course) return;

  const form = document.getElementById("course-form");
  form.classList.remove("hidden");
  document.getElementById("form-title").textContent = "科目を編集";
  document.getElementById("course-id").value = course.id;
  document.getElementById("course-name").value = course.name;
  document.getElementById("course-credits").value = course.credits;
  updateSemesterOptions();
  document.getElementById("course-semester").value = course.semester;
  document.getElementById("course-grade").value = course.grade;
  document.getElementById("course-type").value = course.type;

  // 科目管理タブに切り替え
  document.querySelector('[data-tab="courses"]').click();
}

function deleteCourse(id) {
  if (!confirm("この科目を削除しますか？")) return;
  appData.courses = appData.courses.filter((c) => c.id !== id);
  saveData(appData.settings, appData.courses);
  refreshAll();
}
