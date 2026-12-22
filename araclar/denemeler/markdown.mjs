import assert from "node:assert/strict";

export default async function (t, yukle) {
  const { markdownCevir } = await yukle("/src/lib/bicim/markdown.ts");
  const html = (s) => markdownCevir(s).html;

  await t.test("biçim yoksa düz mesaj gider", () => assert.equal(html("merhaba"), null));
  await t.test("biçimler", () => {
    assert.equal(html("**kalın** ve _italik_"), "<strong>kalın</strong> ve <em>italik</em>");
    assert.equal(html("snake_case_ad **x**"), "snake_case_ad <strong>x</strong>");
    assert.equal(html("`a_b_c **d**`"), "<code>a_b_c **d**</code>");
  });
  await t.test("yazılan HTML kaçırılır", () => {
    assert.equal(html("<img src=x onerror=alert(1)> **x**"), "&lt;img src=x onerror=alert(1)&gt; <strong>x</strong>");
  });
  await t.test("tehlikeli adres bağlantı olmaz", () => {
    assert.ok(!(html("[tıkla](javascript:alert) **x**") ?? "").includes("<a "));
  });
  await t.test("adresin içi biçimlenmez", () => {
    assert.equal(html("[belge](https://ornek.org/_a_/b)"), '<a href="https://ornek.org/_a_/b">belge</a>');
    assert.equal(html("**bak** https://ornek.org/_a_/b"), "<strong>bak</strong> https://ornek.org/_a_/b");
    assert.equal(html("https://ornek.org/_a_/b"), null);
    assert.equal(html("**https://ornek.org/x**"), "<strong>https://ornek.org/x</strong>");
    assert.equal(html("_https://ornek.org/x_"), "<em>https://ornek.org/x</em>");
  });
  await t.test("bağlantının metni biçimlenir", () => {
    assert.equal(html("[**belge**](https://ornek.org)"), '<a href="https://ornek.org"><strong>belge</strong></a>');
  });
}
