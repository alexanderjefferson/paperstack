const $ = (id) => document.getElementById(id),
  pdf = PDFLib.PDFDocument,
  files = [];
let busy = false,
  drag = null;
if (location.protocol === "file:") $("offline").hidden = true;
function lock(value) {
  busy = value;
  $("queue").inert = value;
  $("add").disabled = value;
}
function move(i, j) {
  files.splice(j, 0, files.splice(i, 1)[0]);
  render();
}
function render() {
  const n = files.length;
  $("queue").hidden = !n;
  $("zone").classList.toggle("compact", !!n);
  $("add").textContent = n ? "＋ Add more PDFs" : "＋ Choose PDFs";
  $("stats").textContent =
    n +
    " PDF" +
    (n === 1 ? "" : "s") +
    " · " +
    files.reduce((a, b) => a + b.pages, 0) +
    " pages";
  $("merge").disabled = n < 1;
  $("list").replaceChildren();
  files.forEach(({ file, pages }, i) => {
    const row = document.createElement("div");
    row.className = "row";
    row.draggable = true;
    row.innerHTML =
      "<small>⠿ " +
      (i + 1) +
      "</small><div><b></b><small>" +
      pages +
      " page" +
      (pages === 1 ? "" : "s") +
      " · " +
      (file.size / 1048576).toFixed(2) +
      " MB</small></div>";
    row.querySelector("b").textContent = file.name;
    function control(icon, title, disabled, action) {
      const b = document.createElement("button");
      b.textContent = icon;
      b.title = title;
      b.setAttribute("aria-label", title + " " + file.name);
      b.disabled = disabled;
      b.onclick = action;
      row.append(b);
    }
    control("↑", "Move up", !i, () => move(i, i - 1));
    control("↓", "Move down", i === n - 1, () => move(i, i + 1));
    control("×", "Remove", false, () => {
      files.splice(i, 1);
      render();
    });
    row.ondragstart = (ev) => {
      drag = i;
      ev.dataTransfer.setData("text/plain", String(i));
    };
    row.ondragend = () => (drag = null);
    row.ondragover = (e) => {
      e.preventDefault();
      row.classList.add("over");
    };
    row.ondragleave = () => row.classList.remove("over");
    row.ondrop = (e) => {
      row.classList.remove("over");
      if (drag !== null) {
        e.preventDefault();
        e.stopPropagation();
        move(drag, i);
        drag = null;
      }
    };
    $("list").append(row);
  });
}
async function read(file) {
  return pdf.load(await file.arrayBuffer(), { updateMetadata: false });
}
async function add(batch) {
  if (busy || !batch.length) return;
  lock(true);
  $("errors").textContent = "";
  let i = 0;
  for (const file of batch) {
    $("status").textContent = "Checking " + ++i + " of " + batch.length;
    try {
      const pages = (await read(file)).getPageCount();
      if (!pages) throw Error();
      files.push({ file, pages });
    } catch (e) {
      $("errors").textContent +=
        file.name +
        " skipped. " +
        (e.message.includes("encrypted")
          ? "Unlock this PDF first."
          : "Could not read this PDF.") +
        "\n";
    }
  }
  $("status").textContent = "";
  render();
  lock(false);
}
$("add").onclick = () => $("picker").click();
$("picker").onchange = (e) => {
  add([...e.target.files]);
  e.target.value = "";
};
document.ondragover = (e) => {
  e.preventDefault();
  if (drag === null) $("zone").classList.add("over");
};
document.ondragleave = (e) => {
  if (!e.relatedTarget) $("zone").classList.remove("over");
};
document.ondrop = (e) => {
  e.preventDefault();
  $("zone").classList.remove("over");
  if ($("review").hidden) add([...e.dataTransfer.files]);
};
$("clear").onclick = () => {
  files.length = 0;
  render();
  $("errors").textContent = "";
};
$("merge").onclick = async () => {
  lock(true);
  try {
    const out = await pdf.create();
    let i = 0;
    for (const { file } of files) {
      $("status").textContent = "Merging " + ++i + " of " + files.length;
      const source = await read(file);
      for (const page of await out.copyPages(source, source.getPageIndices()))
        out.addPage(page);
    }
    combined = out;
    total = out.getPageCount();
    $("arrange").hidden = true;
    $("review").hidden = false;
    window.scrollTo(0, 0);
    createGrid();
    selectAll();
    preview(out, ++generation);
  } catch (e) {
    $("errors").textContent =
      "Could not combine these files. Check for damaged PDFs or try a smaller batch.";
  } finally {
    lock(false);
    $("status").textContent = "";
  }
};

let combined,
  total,
  selected,
  observer,
  loading,
  generation = 0,
  renderer;
function moduleUrl(encoded) {
  return URL.createObjectURL(
    new Blob([Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))], {
      type: "text/javascript",
    }),
  );
}
async function preview(doc, token) {
  try {
    if (!renderer)
      renderer = import(moduleUrl("PDF_MODULE")).then((lib) => {
        lib.GlobalWorkerOptions.workerSrc = moduleUrl("PDF_WORKER");
        return lib;
      });
    const lib = await renderer;
    const data = await doc.save();
    if (token !== generation) return;
    loading = lib.getDocument({
      data,
      isEvalSupported: false,
      useSystemFonts: true,
    });
    const view = await loading.promise;
    if (token !== generation) return;
    let chain = Promise.resolve();
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const box = entry.target;
          if (!entry.isIntersecting) {
            box.replaceChildren();
            continue;
          }
          chain = chain
            .then(async () => {
              if (token !== generation || box.childElementCount) return;
              const rect = box.getBoundingClientRect();
              if (rect.bottom < -500 || rect.top > innerHeight + 500) return;
              const page = await view.getPage(Number(box.dataset.page));
              const base = page.getViewport({ scale: 1 });
              const viewport = page.getViewport({
                scale: Math.min(450 / base.width, 600 / base.height),
              });
              const canvas = document.createElement("canvas");
              canvas.width = Math.ceil(viewport.width);
              canvas.height = Math.ceil(viewport.height);
              await page.render({
                canvasContext: canvas.getContext("2d"),
                viewport,
              }).promise;
              page.cleanup();
              box.replaceChildren(canvas);
            })
            .catch(() => (box.textContent = "Preview unavailable"));
        }
      },
      { rootMargin: "400px" },
    );
    document.querySelectorAll(".sheet").forEach((box) => observer.observe(box));
  } catch (e) {
    if (token === generation)
      document
        .querySelectorAll(".sheet")
        .forEach((box) => (box.textContent = "Preview unavailable"));
  }
}
function createGrid() {
  let i = 0;
  for (const { file, pages } of files) {
    for (let j = 1; j <= pages; j++) {
      const n = ++i,
        card = document.createElement("button");
      card.innerHTML =
        '<span class="sheet" data-page="' +
        n +
        '">Loading…</span><b>Page ' +
        n +
        "</b><small></small>";
      card.lastChild.textContent = file.name + " · " + j;
      card.onclick = () => {
        if (selected.has(n)) selected.delete(n);
        else selected.add(n);
        sync();
      };
      $("grid").append(card);
    }
  }
}
function sync(write = true) {
  const ranges = [];
  let start;
  for (let i = 1; i <= total; i++) {
    const on = selected.has(i);
    $("grid").children[i - 1].setAttribute("aria-pressed", String(on));
    if (on && !selected.has(i - 1)) start = i;
    if (on && !selected.has(i + 1))
      ranges.push(start === i ? i : start + "-" + i);
  }
  if (write) $("range").value = ranges.join(", ");
  $("count").textContent = selected.size + " of " + total + " kept";
  $("warning").textContent = selected.size ? "" : "Select at least one page.";
  $("download").disabled = !selected.size;
}
function selectAll() {
  selected = new Set(Array.from({ length: total }, (_, i) => i + 1));
  sync();
}
$("all").onclick = selectAll;
$("none").onclick = () => {
  selected.clear();
  sync();
};
$("range").oninput = () => {
  const next = new Set(),
    value = $("range").value.trim();
  if (value)
    for (const part of value.replace(/\s*[-–]\s*/g, "-").split(/\s*,\s*|\s+/)) {
      const match = /^(\d+)(?:-(\d+))?$/.exec(part);
      const a = Number(match?.[1]),
        b = Number(match?.[2] ?? a);
      if (!match || a < 1 || b < a || b > total) {
        $("warning").textContent =
          "Enter pages from 1 to " +
          total +
          " with ascending ranges. The last valid selection is shown.";
        $("download").disabled = true;
        return;
      }
      for (let n = a; n <= b; n++) next.add(n);
    }
  selected = next;
  sync(false);
};
$("back").onclick = () => {
  generation++;
  observer?.disconnect();
  loading?.destroy();
  loading = null;
  $("grid").replaceChildren();
  combined = null;
  $("review").hidden = true;
  $("arrange").hidden = false;
  window.scrollTo(0, 0);
};
$("download").onclick = async () => {
  $("review").inert = true;
  $("download").textContent = "Preparing…";
  try {
    const out = await pdf.create();
    const indices = combined
      .getPageIndices()
      .filter((i) => selected.has(i + 1));
    for (const page of await out.copyPages(combined, indices))
      out.addPage(page);
    const link = document.createElement("a");
    link.download =
      ($("filename")
        .value.trim()
        .replace(/\.pdf$/i, "") || "Merged") + ".pdf";
    link.href = URL.createObjectURL(
      new Blob([await out.save()], { type: "application/pdf" }),
    );
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  } catch (e) {
    $("warning").textContent = "Could not save the PDF. Try fewer pages.";
  } finally {
    $("review").inert = false;
    $("download").textContent = "Download PDF ↓";
  }
};
