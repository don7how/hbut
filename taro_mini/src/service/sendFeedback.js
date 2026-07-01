import { giteeRequest } from "../utils/request";

// 反馈提交到的 Gitee 仓库
// REPO_OWNER: 仓库拥有者的个人空间地址（Gitee 主页 URL 中 gitee.com/ 后面的那一段）
// REPO_NAME:  仓库路径名（仓库 URL 中 owner/ 后面的那一段）
const REPO_OWNER = "don07";
const REPO_NAME = "hbut";

/**
 * 提交反馈到 Gitee Issue
 * @param {string} token - 用户的 Gitee access_token
 * @param {string} content - 反馈内容
 * @param {string} contact - 联系方式（选填）
 */
export async function sendFeedback({ token, content, contact }) {
  const titleLine = content.replace(/\n/g, " ").slice(0, 40);
  const title = `[反馈] ${titleLine}${content.length > 40 ? "..." : ""}`;

  let body = `## 反馈内容\n\n${content}`;
  if (contact) {
    body += `\n\n---\n**联系方式**: ${contact}`;
  }

  const response = await giteeRequest.post(
    `api/v5/repos/${REPO_OWNER}/issues`,
    {
      access_token: token,
      repo: REPO_NAME,
      title,
      body,
      security_hole: "false",
    },
    {
      headers: {
        "Content-Type": "application/json;charset=UTF-8",
      },
    },
  );

  if (response.status !== 201) {
    console.warn("[sendFeedback] 提交失败, status:", response.status);
    throw new Error("提交反馈失败");
  }

  return response.data;
}
