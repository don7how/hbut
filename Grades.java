import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

/**
 * 解析"全部成绩查询"返回的数据，按学期分组输出，并计算 GPA / 加权平均分。
 *
 * 独立测试：把成绩 JSON 存成 grades_raw.json，然后
 *   javac -encoding UTF-8 Json.java Grades.java
 *   java Grades                 (默认读 grades_raw.json)
 *   java Grades 别的文件.json
 *
 * 湖工大绩点算法（反推得到）：绩点 = (分数-50)/10，低于60记0。
 */
public class Grades {

    @SuppressWarnings("unchecked")
    public static List<Map<String, Object>> resultsOf(String raw) {
        Object o = Json.parse(raw);
        List<Map<String, Object>> out = new ArrayList<>();
        if (!(o instanceof Map)) return out;
        Object res = ((Map<String, Object>) o).get("results");
        if (res instanceof List)
            for (Object r : (List<Object>) res)
                if (r instanceof Map) out.add((Map<String, Object>) r);
        return out;
    }

    static String str(Map<String, Object> r, String k) {
        Object v = r.get(k);
        return v == null ? "" : String.valueOf(v);
    }

    static double dbl(String s) {
        try { return Double.parseDouble(s.trim()); } catch (Exception e) { return Double.NaN; }
    }

    /** 去掉课程名前的 [编号] 前缀。 */
    static String courseName(String kcmc) {
        return kcmc.replaceFirst("^\\[[^\\]]*\\]\\s*", "").trim();
    }

    // ----- 终端对齐：中文算 2 个宽度 -----
    static int width(String s) {
        int w = 0;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            boolean wide = (c >= 0x1100 && (c <= 0x115F
                    || (c >= 0x2E80 && c <= 0xA4CF) || (c >= 0xAC00 && c <= 0xD7A3)
                    || (c >= 0xF900 && c <= 0xFAFF) || (c >= 0xFE30 && c <= 0xFE4F)
                    || (c >= 0xFF00 && c <= 0xFF60) || (c >= 0xFFE0 && c <= 0xFFE6)));
            w += wide ? 2 : 1;
        }
        return w;
    }

    static String pad(String s, int w) {
        StringBuilder b = new StringBuilder(s);
        while (width(b.toString()) < w) b.append(' ');
        return b.toString();
    }

    /** 截断到指定显示宽度。 */
    static String clip(String s, int w) {
        if (width(s) <= w) return s;
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            if (width(b.toString() + s.charAt(i)) > w - 1) { b.append("…"); break; }
            b.append(s.charAt(i));
        }
        return b.toString();
    }

    public static void printReport(List<Map<String, Object>> rows) {
        if (rows.isEmpty()) { System.out.println("（没有成绩数据）"); return; }

        // 按学期分组，学期升序
        Map<String, List<Map<String, Object>>> bySem = new TreeMap<>();
        for (Map<String, Object> r : rows)
            bySem.computeIfAbsent(str(r, "xnxq"), k -> new ArrayList<>()).add(r);

        double allXf = 0, allXfjd = 0, allWeighted = 0, allWeightBase = 0, allEarned = 0;
        int allFail = 0;

        for (Map.Entry<String, List<Map<String, Object>>> e : bySem.entrySet()) {
            System.out.println("\n══════ " + e.getKey() + " ══════");
            System.out.println(pad("课程", 30) + pad("学分", 6) + pad("成绩", 8) + pad("绩点", 6) + "开课学院");
            System.out.println("─────────────────────────────────────────────────────────────────");

            double semXf = 0, semXfjd = 0, semWeighted = 0, semBase = 0;
            for (Map<String, Object> r : e.getValue()) {
                String name = courseName(str(r, "kcmc"));
                if (!"0".equals(str(r, "sfbk")) && !str(r, "sfbk").isEmpty()) name += "(补考)";
                double xf = dbl(str(r, "xf"));
                double xfjd = dbl(str(r, "xfjd"));
                String cjStr = str(r, "zhcj");
                double cj = dbl(cjStr);
                double jd = (!Double.isNaN(xfjd) && xf > 0) ? xfjd / xf : Double.NaN;

                System.out.println(
                        pad(clip(name, 30), 30)
                                + pad(Double.isNaN(xf) ? "-" : trim(xf), 6)
                                + pad(cjStr.isEmpty() ? "-" : cjStr, 8)
                                + pad(Double.isNaN(jd) ? "-" : String.format("%.1f", jd), 6)
                                + str(r, "kkyxmc"));

                if (!Double.isNaN(xf)) {
                    semXf += xf;
                    if (!Double.isNaN(xfjd)) semXfjd += xfjd;
                    if (!Double.isNaN(cj)) { semWeighted += xf * cj; semBase += xf; }
                }
                double hdxf = dbl(str(r, "hdxf"));
                if (!Double.isNaN(hdxf)) allEarned += hdxf;
                if (!Double.isNaN(cj) && cj < 60) allFail++;
            }
            System.out.printf("  小计: 学分 %s  GPA %.2f  加权均分 %.1f%n",
                    trim(semXf),
                    semXf > 0 ? semXfjd / semXf : 0.0,
                    semBase > 0 ? semWeighted / semBase : 0.0);

            allXf += semXf; allXfjd += semXfjd; allWeighted += semWeighted; allWeightBase += semBase;
        }

        System.out.println("\n╔══════════════ 总计 ══════════════╗");
        System.out.printf("  课程数      : %d 门%n", rows.size());
        System.out.printf("  修读总学分  : %s%n", trim(allXf));
        System.out.printf("  获得总学分  : %s%n", trim(allEarned));
        System.out.printf("  平均学分绩点(GPA): %.3f%n", allXf > 0 ? allXfjd / allXf : 0.0);
        System.out.printf("  加权平均分  : %.2f%n", allWeightBase > 0 ? allWeighted / allWeightBase : 0.0);
        System.out.printf("  不及格门数  : %d%n", allFail);
        System.out.println("╚══════════════════════════════════╝");
    }

    /** 去掉数字多余的 .0 */
    static String trim(double d) {
        if (d == Math.rint(d)) return Long.toString((long) d);
        return String.valueOf(d);
    }

    public static void main(String[] args) throws Exception {
        String file = args.length > 0 ? args[0] : "grades_raw.json";
        String raw = new String(Files.readAllBytes(Paths.get(file)), StandardCharsets.UTF_8);
        printReport(resultsOf(raw));
    }
}
