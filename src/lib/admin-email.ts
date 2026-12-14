export type AdminEmailField = { label: string; value: string };

export type AdminEmailContent = {
  preheader: string;
  title: string;
  description: string;
  fields: AdminEmailField[];
  actionLabel: string;
  actionUrl: string;
};

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function renderAdminEmail(content: AdminEmailContent) {
  const logoContentId = "qastart-logo";
  const fieldsHtml = content.fields
    .map(
      ({ label, value }) => `
        <tr>
          <td style="padding:11px 0;color:#69708a;font-size:14px;vertical-align:top">${escapeHtml(label)}</td>
          <td style="padding:11px 0;color:#11152d;font-size:14px;font-weight:600;text-align:right;vertical-align:top">${escapeHtml(value)}</td>
        </tr>`,
    )
    .join("");

  const html = `<!doctype html>
<html lang="ru">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(content.title)}</title></head>
  <body style="margin:0;background:#f4f2ff;color:#11152d;font-family:Arial,Helvetica,sans-serif">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(content.preheader)}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f2ff;padding:32px 12px">
      <tr><td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#fff;border:1px solid #e6e2fb;border-radius:20px;overflow:hidden">
          <tr><td style="padding:22px 28px;background:#f8f7ff;border-bottom:1px solid #ece9fa">
            <table role="presentation" cellspacing="0" cellpadding="0"><tr>
              <td style="vertical-align:middle"><img src="cid:${logoContentId}" alt="QA Start" width="40" height="40" style="display:block;width:40px;height:40px;border:0;border-radius:50%"></td>
              <td style="padding-left:12px;vertical-align:middle">
                <div style="color:#11152d;font-size:14px;font-weight:700;letter-spacing:.2px">QA START</div>
                <div style="margin-top:5px;color:#6b7188;font-size:13px">Уведомление администратора</div>
              </td>
            </tr></table>
          </td></tr>
          <tr><td style="padding:30px 28px 14px">
            <h1 style="margin:0;color:#11152d;font-size:24px;line-height:1.3">${escapeHtml(content.title)}</h1>
            <p style="margin:12px 0 0;color:#59617b;font-size:15px;line-height:1.65">${escapeHtml(content.description)}</p>
          </td></tr>
          <tr><td style="padding:8px 28px 20px">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;border-top:1px solid #eeeefa;border-bottom:1px solid #eeeefa">${fieldsHtml}
            </table>
          </td></tr>
          <tr><td style="padding:0 28px 28px">
            <a href="${escapeHtml(content.actionUrl)}" style="display:inline-block;border-radius:12px;background:#5135f5;color:#fff;text-decoration:none;font-size:14px;font-weight:700;padding:13px 20px">${escapeHtml(content.actionLabel)}</a>
          </td></tr>
          <tr><td style="padding:18px 28px;background:#faf9ff;color:#7a8095;font-size:12px;line-height:1.6">Это автоматическое письмо QA Start. На него не нужно отвечать.</td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;

  const text = [
    "QA START · Уведомление администратора",
    "",
    content.title,
    content.description,
    "",
    ...content.fields.map(({ label, value }) => `${label}: ${value}`),
    "",
    `${content.actionLabel}: ${content.actionUrl}`,
  ].join("\n");

  return {
    html,
    text,
    attachments: [
      {
        path: "https://startqa.ru/favicon.png?v=12",
        filename: "qastart-logo.png",
        contentId: logoContentId,
      },
    ],
  };
}
