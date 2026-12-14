import assert from "node:assert/strict";
import test from "node:test";
import { renderAdminEmail } from "../../src/lib/admin-email.ts";

test("admin email has branded HTML and a plain-text alternative", () => {
  const message = renderAdminEmail({
    preheader: "Новый ученик QA Start",
    title: "К курсу присоединился новый ученик",
    description: "Новая учётная запись готова к обучению.",
    fields: [
      { label: "Студент", value: "Иван Иванов" },
      { label: "Логин", value: "qa_12345" },
    ],
    actionLabel: "Открыть список студентов",
    actionUrl: "https://startqa.ru/admin/students",
  });

  assert.match(message.html, /QA START/);
  assert.match(message.html, /src="cid:qastart-logo"/);
  assert.deepEqual(message.attachments, [
    {
      path: "https://startqa.ru/favicon.png?v=13",
      filename: "qastart-logo.png",
      contentId: "qastart-logo",
    },
  ]);
  assert.match(message.html, /border-radius:20px/);
  assert.match(message.html, /background:#5135f5/);
  assert.match(message.html, /Иван Иванов/);
  assert.match(message.html, /https:\/\/startqa\.ru\/admin\/students/);
  assert.match(message.text, /Студент: Иван Иванов/);
  assert.match(message.text, /Логин: qa_12345/);
});

test("admin email escapes user-provided HTML in all visible content", () => {
  const message = renderAdminEmail({
    preheader: "<script>alert(1)</script>",
    title: "<img src=x onerror=alert(1)>",
    description: "A & B",
    fields: [{ label: "Имя", value: "Иван <b>тест</b> & 'QA'" }],
    actionLabel: "Проверить <сейчас>",
    actionUrl: "https://startqa.ru/admin/commerce?a=1&b=2",
  });

  assert.doesNotMatch(message.html, /<script>|<img src=x|<b>тест/);
  assert.match(message.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(message.html, /Иван &lt;b&gt;тест&lt;\/b&gt; &amp; &#39;QA&#39;/);
  assert.match(message.html, /a=1&amp;b=2/);
});
