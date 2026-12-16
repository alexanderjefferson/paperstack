const fs = require("node:fs");
const read = (path) => fs.readFileSync(path, "utf8");
const library =
  "/*" +
  read("pdf-lib-LICENSE.md") +
  "*/\n" +
  read("node_modules/pdf-lib/dist/pdf-lib.min.js");
const bundle = (name) =>
  fs
    .readFileSync("node_modules/pdfjs-dist/build/" + name + ".min.mjs")
    .toString("base64");
const html = read("src/template.html")
  .replace("/*STYLE*/", () => read("src/style.css"))
  .replace("/*LIB*/", () => "/*" + read("pdfjs-LICENSE.txt") + "*/\n" + library)
  .replace("/*APP*/", () =>
    read("src/app.js")
      .replace("PDF_MODULE", bundle("pdf"))
      .replace("PDF_WORKER", bundle("pdf.worker")),
  );
fs.writeFileSync("index.html", html);
