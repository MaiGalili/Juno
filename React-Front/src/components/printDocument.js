export function printDocument(markup, title) {
  const frame = document.createElement("iframe");
  frame.title = title;
  frame.style.cssText = "position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0";
  frame.onload = () => {
    const page = frame.contentWindow;
    page.addEventListener("afterprint", () => frame.remove(), { once: true });
    page.focus();
    page.print();
  };
  frame.srcdoc = "<!doctype html>" + markup;
  document.body.appendChild(frame);
}
