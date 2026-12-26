const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { transformSync } = require(process.env.ESBUILD_PATH || 'esbuild');
const src = path.resolve(__dirname, fs.existsSync(path.join(__dirname, 'src')) ? 'src' : '../src');

// 加载真实业务源码，仅替换小程序平台和外部接口，无需真实账号或网络。
function loader(mocks = {}, globals = {}) {
  const loaded = new Map();
  function load(file) {
    if (Object.hasOwn(mocks, file)) return mocks[file];
    const full = path.resolve(src, file);
    if (loaded.has(full)) return loaded.get(full).exports;
    const module = { exports: {} };
    loaded.set(full, module);
    const code = transformSync(fs.readFileSync(full, 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code;
    const localRequire = (id) => {
      if (Object.hasOwn(mocks, id)) return mocks[id];
      if (!id.startsWith('.')) return require(id);
      let resolved = path.resolve(path.dirname(full), id);
      if (!path.extname(resolved)) resolved += '.js';
      return load(path.relative(src, resolved).split(path.sep).join('/'));
    };
    vm.runInNewContext(code, { module, exports: module.exports, require: localRequire,
      setTimeout, clearTimeout, console: { log() {}, warn() {}, error() {} }, ...globals }, { filename: full });
    return module.exports;
  }
  return load;
}
const silent = { error() {}, warn() {}, info() {} };
const never = () => new Promise(() => {});
const offline = () => Promise.reject(new Error('offline'));

test('取消只中止当前页任务，迟到结果无效，其他页请求继续', async () => {
  const a = {}, b = {};
  const control = loader({ '@tarojs/taro': { getCurrentPages: () => [a] } })('utils/requestControl.js');
  let finish, aborted = 0;
  const task = new Promise((resolve) => { finish = resolve; });
  task.abort = () => { aborted++; };
  const cancelled = control.runTask(() => task);
  const other = control.runTask(() => Promise.resolve(42), { owner: b });
  const check = assert.rejects(cancelled, (e) => e.cancelled === true);
  control.cancelPageRequests(a);
  finish('late');
  await check;
  assert.equal(aborted, 1);
  assert.equal(await other, 42);
});

test('任务超时主动 abort，无 abort 的云请求同样结束等待', async () => {
  const control = loader({ '@tarojs/taro': { getCurrentPages: () => [] } })('utils/requestControl.js');
  let aborted = false;
  const task = never(); task.abort = () => { aborted = true; };
  await assert.rejects(control.runTask(() => task, { timeout: 5 }), (e) => e.timeout);
  assert.equal(aborted, true);
  await assert.rejects(control.runTask(never, { timeout: 5 }), (e) => e.timeout);
});

test('拒绝定位不弹设置；成功定位原样返回；异常坐标拒绝', async () => {
  let denied = true, calls = 0;
  let location = { latitude: 30.4, longitude: 114.3 };
  const taro = { getCurrentPages: () => [], getSetting: async () => ({ authSetting: { 'scope.userLocation': !denied } }),
    getLocation: async () => { calls++; return location; } };
  const getLocation = loader({ '@tarojs/taro': taro })('utils/getLocation.js').default;
  await assert.rejects(getLocation(), /未授权/);
  assert.equal(calls, 0);
  denied = false;
  assert.equal((await getLocation()).latitude, 30.4);
  location = { latitude: NaN, longitude: 114.3 };
  await assert.rejects(getLocation(), /无效/);
});

test('定位和权限接口不回调时，截止时间释放等待', async () => {
  const taro = { getCurrentPages: () => [], getSetting: never };
  const getLocation = loader({ '@tarojs/taro': taro }, {
    setTimeout: (fn, delay) => setTimeout(fn, Math.min(delay, 5)),
  })('utils/getLocation.js').default;
  await assert.rejects(getLocation(), (e) => e.timeout);
});

function weatherFixture(location, weather = async () => ({ current: { temperature_2m: 25 } })) {
  const calls = [], store = new Map();
  const load = loader({
    'utils/cache.js': { get: (k) => store.get(k), set: (k, v) => store.set(k, v) },
    'utils/getLocation.js': location, 'utils/getArea.js': async () => ({ city: '实测城市', locality: '实测位置' }),
    'utils/getWeather.js': async (...args) => { calls.push(args); return weather(); },
    'utils/runtimeLogger.js': silent,
  });
  return { ...load('service/weatherInfo.js'), calls };
}
test('定位失败默认湖北工业大学，并成功请求天气', async () => {
  const f = weatherFixture(offline);
  const data = await f.default.init(true);
  assert.equal(data.locality, '湖北工业大学');
  assert.equal(data.city, '武汉市');
  assert.equal(f.calls[0][0], f.DEFAULT_LOCATION.latitude);
  assert.equal(f.calls[0][1], f.DEFAULT_LOCATION.longitude);
});
test('定位取消不会当作定位失败发起默认天气请求', async () => {
  const f = weatherFixture(() => Promise.reject(Object.assign(new Error(), { cancelled: true })));
  await assert.rejects(f.default.init(true), (e) => e.cancelled);
  assert.equal(f.calls.length, 0);
});
test('天气失败回退完整旧位置与旧时间，无缓存则显示失败', async () => {
  let fail = false, gpsFail = false;
  const f = weatherFixture(() => gpsFail ? offline() : Promise.resolve({ latitude: 10, longitude: 20 }),
    () => fail ? offline() : Promise.resolve({ current: { temperature_2m: 25 } }));
  const previous = await f.default.init(true);
  fail = gpsFail = true;
  const next = await f.default.init(true);
  assert.equal(next.latitude, 10);
  assert.equal(next.city, '实测城市');
  assert.equal(next.fetchTime, previous.fetchTime);
  await assert.rejects(weatherFixture(offline, offline).default.init(true), /天气数据获取失败/);
});

const semester = '2026-2027-1';
const sample = { semester, semesterList: [semester], courses: [{ kcmc: '数学', djc: [1, 2], zcstr: [1] }],
  weeks: [{ zc: 1, rqfw: '2026-09-07~2026-09-13' }], timeTable: [{ jc: 1 }], currentWeek: 1, practiceData: [], savedAt: 123 };
function courseFixture() {
  let account = 'A';
  const store = new Map();
  const api = { getSemesterList: async () => [semester], getAllSchedule: async () => sample.courses,
    getAllWeek: async () => sample.weeks, getTimeTable: async () => sample.timeTable,
    getCurrentWeek: async () => 1, getExtroInfo: async () => [] };
  const load = loader({
    '@tarojs/taro': { getCurrentPages: () => [] }, 'service/index.js': api,
    'service/userInfo.js': { getAccount: () => ({ stuId: account }),
      getValues: () => ({ stuId: account, university: '湖北工业大学', isMock: false }) },
    'utils/cache.js': { get: (k) => store.get(k), set: (k, v) => { store.set(k, v); return true; } },
  });
  return { api, ...load('service/courseData.js'), ...load('service/courseCache.js'), switchAccount: (value) => { account = value; } };
}
test('课表成功持久化，断网重进和刷新失败保留旧表与保存时间', async () => {
  const f = courseFixture();
  const fresh = await f.loadCourseData(semester, [semester]);
  assert.equal(f.getCachedCourse(semester).courses[0].kcmc, '数学');
  Object.keys(f.api).forEach((key) => { f.api[key] = offline; });
  const old = await f.loadCourseData(semester, [semester]);
  assert.equal(old.stale, true);
  assert.equal(old.savedAt, fresh.savedAt);
  assert.equal((await f.loadCourseSemesters()).list[0], semester);
});
test('空课表是有效结果，覆盖旧课表并可构建空网格', async () => {
  const f = courseFixture(); f.saveCachedCourse(sample);
  f.api.getAllSchedule = async () => [];
  const result = await f.loadCourseData(semester, [semester]);
  assert.equal(result.courses.length, 0);
  assert.equal(result.stale, false);
  assert.equal(f.getCachedCourse(semester).courses.length, 0);
});
test('未发布、异常时间表时回退同学期缓存；无缓存时抛错', async () => {
  const f = courseFixture(); f.saveCachedCourse(sample);
  f.api.getAllSchedule = () => Promise.reject(new Error('学期暂未发布'));
  assert.equal((await f.loadCourseData(semester, [semester])).stale, true);
  await assert.rejects(f.loadCourseData('2027-2028-1', ['2027-2028-1']), /未发布/);
  f.api.getAllSchedule = async () => sample.courses;
  f.api.getTimeTable = async () => [];
  assert.equal((await f.loadCourseData(semester, [semester])).savedAt, 123);
});
test('按账号、学期隔离；坏快照不使用', () => {
  const f = courseFixture(); f.saveCachedCourse(sample);
  assert.equal(f.getCachedCourse('2027-2028-1'), null);
  f.switchAccount('B'); assert.equal(f.getCachedCourse(), null);
  assert.equal(f.saveCachedCourse({ ...sample, timeTable: [] }), false);
  f.switchAccount('A'); assert.equal(f.getCachedCourse().semester, semester);
});
test('取消不会回退成成功，也不覆盖已有缓存', async () => {
  const f = courseFixture(); f.saveCachedCourse(sample);
  f.api.getAllSchedule = () => Promise.reject(Object.assign(new Error(), { cancelled: true }));
  await assert.rejects(f.loadCourseData(semester, [semester]), (e) => e.cancelled);
  assert.equal(f.getCachedCourse().savedAt, 123);
});
test('迟到的旧刷新不能覆盖新刷新', async () => {
  const f = courseFixture();
  let release;
  f.api.getAllSchedule = () => new Promise((resolve) => { release = resolve; });
  const old = f.loadCourseData(semester, [semester]);
  const check = assert.rejects(old, (e) => e.cancelled);
  f.api.getAllSchedule = async () => [];
  await f.loadCourseData(semester, [semester]);
  release(sample.courses);
  await check;
  assert.equal(f.getCachedCourse().courses.length, 0);
});
test('请求途中换账号，不写入新账号缓存', async () => {
  const f = courseFixture();
  let release;
  f.api.getAllSchedule = () => new Promise((resolve) => { release = resolve; });
  const old = f.loadCourseData(semester, [semester]);
  const check = assert.rejects(old, (e) => e.cancelled);
  f.switchAccount('B'); release(sample.courses);
  await check;
  assert.equal(f.getCachedCourse(), null);
});
test('异常学期快速拒绝，不触发同步死循环', () => {
  const { getSemesterList } = loader()('utils/semesterHelper.js');
  for (const [year, term] of [['bad', semester], ['2028', semester], ['2024', 'oops'], ['2024', '2026-2027-3']]) {
    assert.throws(() => getSemesterList(year, term), /无效/);
  }
  assert.equal(getSemesterList('2024', semester).length, 5);
});

test('请求层取消后不写 Cookie，不触发会话跳转', async () => {
  const page = { route: 'modules/pages/student/index' };
  let finish, writes = 0, redirects = 0;
  class Cookies {
    toString() { return ''; }
    clear() {}
    parseAndMerge() { writes++; }
  }
  const taro = { getCurrentPages: () => [page], request: () => new Promise((resolve) => { finish = resolve; }) };
  const load = loader({ '@tarojs/taro': taro, 'utils/cookies.js': Cookies,
    'config/api.js': { API_BASE: { hbut: 'https://example.test', backend: 'https://example.test' }, CLOUD: {} },
    'utils/runtimeLogger.js': silent,
    'utils/sessionGuard.js': { notifySessionExpired: () => { redirects++; }, SessionExpiredError: Error },
  });
  const request = load('utils/request.js').hbutRequest.get('/schedule');
  const check = assert.rejects(request, (e) => e.cancelled);
  load('utils/requestControl.js').cancelPageRequests(page);
  finish({ statusCode: 302, header: { Location: 'https://auth.hbut.edu.cn', 'Set-Cookie': 'old=value' } });
  await check;
  assert.equal(writes, 0);
  assert.equal(redirects, 0);
});

test('课表会话失效保留缓存页；其他页面仍执行原有登录跳转', async () => {
  const page = { route: 'pages/course/index' };
  let redirects = 0;
  class Cookies { toString() { return ''; } clear() {} }
  const taro = { getCurrentPages: () => [page], request: async () => ({
    statusCode: 302, header: { Location: 'https://auth.hbut.edu.cn' },
  }) };
  class SessionError extends Error { constructor() { super(); this.sessionExpired = true; } }
  const load = loader({ '@tarojs/taro': taro, 'utils/cookies.js': Cookies,
    'config/api.js': { API_BASE: { hbut: 'https://example.test', backend: 'https://example.test' }, CLOUD: {} },
    'utils/runtimeLogger.js': silent,
    'utils/sessionGuard.js': { notifySessionExpired: () => { redirects++; }, SessionExpiredError: SessionError },
  });
  const request = load('utils/request.js').hbutRequest;
  await assert.rejects(request.get('/schedule'), (e) => e.sessionExpired);
  assert.equal(redirects, 0);
  page.route = 'modules/pages/exam/index';
  await assert.rejects(request.get('/exam'), (e) => e.sessionExpired);
  assert.equal(redirects, 1);
});

test('教务验证码或封禁页直接进入重新登录流程', async () => {
  let redirects = 0;
  class SessionError extends Error {
    constructor() { super('登录已过期，请重新登录'); this.sessionExpired = true; }
  }
  const retry = loader({
    'utils/sessionGuard.js': {
      notifySessionExpired: () => { redirects++; },
      SessionExpiredError: SessionError,
    },
  })('service/hbut/autoRetry.js').AutoRetry;
  for (const html of ['<div id="captcha"></div>', '<script src="chaoxing.com/load.min.js"></script>', 'ban_error']) {
    await assert.rejects(retry(async () => ({ data: html })), (e) => e.sessionExpired);
  }
  assert.equal(redirects, 3);
  assert.equal((await retry(async () => ({ data: { ret: 0 } }))).data.ret, 0);
});

test('教务拒绝个别功能时保留登录态，成绩查询可继续使用', async () => {
  let redirects = 0, writes = 0, reports = 0;
  const taro = { getCurrentPages: () => [], request: async ({ url }) => {
    if (url.includes('xsdQueryXscjList')) {
      return { statusCode: 200, header: {}, data: { ret: 0, total: 1, results: [{ xnxq: semester, kcmc: '数学', zhcj: 85 }] } };
    }
    if (url.includes('loginType=1')) reports++;
    return { statusCode: 400, header: { 'Set-Cookie': 'invalid=value' }, data: 'Student Access Denied' };
  } };
  const load = loader({
    '@tarojs/taro': taro, 'utils/runtimeLogger.js': silent,
    'utils/cookies.js': class { toString() { return ''; } parseAndMerge() { writes++; } },
    'service/userInfo.js': { isMock: false },
    'utils/sessionGuard.js': { notifySessionExpired: () => { redirects++; }, SessionExpiredError: Error },
  });
  const { getScores } = load('service/hbut/getScores.js');
  for (let i = 0; i < 2; i++) {
    assert.equal((await getScores(semester, true))[0].zhcj, 85);
  }
  await assert.rejects(load('utils/request.js').hbutRequest.get('/schedule'), e => e.accessDenied && !e.sessionExpired);
  assert.equal(reports, 1);
  assert.equal(writes, 0);
  assert.equal(redirects, 0);
});

test('天气和定位共享凭证请求，503 后允许手动重试', async () => {
  let calls = 0;
  const load = loader({
    '@tarojs/taro': { getStorageSync: () => null },
    'utils/request.js': { backendRequest: { get: async () => {
      calls++;
      return { status: 503, data: { ok: false } };
    } } },
    'utils/runtimeLogger.js': silent,
  });
  const getWeather = load('utils/getWeather.js').default;
  const getArea = load('utils/getArea.js').default;
  const results = await Promise.allSettled([getWeather(30, 114), getArea(30, 114)]);
  assert.ok(results.every(r => r.reason?.weatherUnavailable));
  assert.equal(calls, 1);
  await assert.rejects(getWeather(30, 114), e => e.weatherUnavailable);
  assert.equal(calls, 2);
});

test('同时刷新周次和节次只请求一次，失败后能重新请求', async () => {
  let calls = 0;
  const load = loader({
    'service/userInfo.js': { isMock: false },
    'utils/request.js': { hbutRequest: { get: async () => {
      if (++calls === 1) throw new Error('offline');
      return { status: 200, data: { ret: 0, data: {
        zclist: [{ zc: 1, rqfw: '2026-09-07~2026-09-13' }], jcsjszList: [{ jc: 1, kssj: '08:00' }],
      } } };
    } } },
    'utils/sessionGuard.js': { notifySessionExpired() {}, SessionExpiredError: Error },
  });
  const fetchBoth = () => Promise.all([
    load('service/hbut/GetAllWeek.js').getAllWeek(semester, true),
    load('service/hbut/GetTimeTable.js').getTimeTable(semester, true),
  ]);
  await assert.rejects(fetchBoth(), /offline/);
  const [weeks, times] = await fetchBoth();
  assert.equal(weeks[0].zc, 1);
  assert.equal(times[0].startTime, '08:00');
  assert.equal(calls, 2);
});

test('考试按本地时间排序，缺失或无效日期排最后', () => {
  const { parseExamTime, extractExamInfo } = loader()('utils/hbut/examHelper.js');
  const times = ['', '2026-12-25 10:15~12:15', '2026-12-24 14:00~15:30'];
  const { exams } = extractExamInfo({ results: times.map(kssj => ({ kssj })) });
  assert.equal(exams[0].kssj, times[2]);
  assert.equal(exams[2].kssj, '');
  assert.equal(parseExamTime(times[1]).start.getHours(), 10);
  assert.equal(parseExamTime('2026-02-30 10:15~12:15'), null);
});

test('新版预警按严重度排序，忽略已解除和被替代的预警', async () => {
  const alerts = [
    { id: 'old', severity: 'minor' },
    { id: 'update', severity: 'severe', messageType: { code: 'update', supersedes: ['old'] },
      eventType: { name: '大风' }, color: { code: 'orange' }, description: '大风预警' },
    { id: 'cancelled', severity: 'extreme', messageType: { code: 'cancel' } },
    { id: 'second', severity: 'moderate' },
  ];
  const load = loader({
    'utils/qweatherAuth.js': { getQweatherToken: async () => 'test' },
    'utils/request.js': { get: async (url) => ({
      status: 200, data: url.includes('/weatheralert/v1/current/30.48/114.31') ? { alerts } : { code: '200' },
    }) },
  });
  const weather = await load('utils/getWeather.js').default(30.48, 114.31);
  assert.equal(weather.warnings.map(w => w.id).join(','), 'update,second');
  assert.equal(weather.warnings[0].typeName, '大风');
  assert.equal(weather.warnings[0].severityColor, 'orange');
  assert.equal(weather.warnings[0].text, '大风预警');
});
