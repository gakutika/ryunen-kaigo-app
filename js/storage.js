/**
 * storage.js - ブラウザの localStorage にデータを保存・読み込み
 *
 * localStorage = ブラウザにデータを保存する仕組み（ページを閉じても残る）
 */

const STORAGE_KEY = "ryunen-kaigo-data";

// デフォルトの設定値
const DEFAULT_SETTINGS = {
  name: "",
  enrollmentYear: 2024,
  currentYear: 1,
  totalCredits: 124,
  creditsPerYear: 31,
  minGpa: 2.0,
  studyYears: 4,
};

/**
 * 保存されているデータを読み込む
 * @returns {{ settings: Object, courses: Array }}
 */
function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { settings: { ...DEFAULT_SETTINGS }, courses: [] };
    }
    const data = JSON.parse(raw);
    return {
      settings: { ...DEFAULT_SETTINGS, ...data.settings },
      courses: data.courses || [],
    };
  } catch {
    // データが壊れていた場合は初期状態に戻す
    return { settings: { ...DEFAULT_SETTINGS }, courses: [] };
  }
}

/**
 * データを保存する
 * @param {Object} settings
 * @param {Array} courses
 */
function saveData(settings, courses) {
  const data = { settings, courses };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

/**
 * 全データを削除（リセット）
 */
function resetData() {
  localStorage.removeItem(STORAGE_KEY);
}
