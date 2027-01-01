import "server-only";
import { Zip, ZipDeflate, strToU8 } from "fflate";

const sheetNS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const relNS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const packageNS = "http://schemas.openxmlformats.org/package/2006";
const spreadsheet = "application/vnd.openxmlformats-officedocument.spreadsheetml";

function relationship(type: string, target: string) {
  return `<Relationships xmlns="${packageNS}/relationships"><Relationship Id="rId1" Type="${relNS}/${type}" Target="${target}"/></Relationships>`;
}

function textCell(value: string) {
  // Inline strings keep user input literal, even when it starts with '='.
  const text = value.replace(/_x[\da-f]{4}_/gi, (match) => "_x005F" + match)
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\r", "&#13;");
  return `<c t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`;
}

export function leadWorkbook(write: (chunk: Uint8Array) => void) {
  const zip = new Zip((error, chunk) => {
    if (error) throw error;
    write(chunk);
  });
  function part(path: string, xml: string) {
    const file = new ZipDeflate(path);
    zip.add(file);
    file.push(strToU8(xml), true);
  }

  part("[Content_Types].xml", `<Types xmlns="${packageNS}/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Override PartName="/xl/workbook.xml" ContentType="${spreadsheet}.sheet.main+xml"/>
    <Override PartName="/xl/worksheets/sheet1.xml" ContentType="${spreadsheet}.worksheet+xml"/>
  </Types>`);
  part("_rels/.rels", relationship("officeDocument", "xl/workbook.xml"));
  part("xl/workbook.xml", `<workbook xmlns="${sheetNS}" xmlns:r="${relNS}"><sheets><sheet name="Leads" sheetId="1" r:id="rId1"/></sheets></workbook>`);
  part("xl/_rels/workbook.xml.rels", relationship("worksheet", "worksheets/sheet1.xml"));

  const sheet = new ZipDeflate("xl/worksheets/sheet1.xml");
  zip.add(sheet);
  sheet.push(strToU8(`<worksheet xmlns="${sheetNS}"><sheetData>`));
  return {
    row(values: string[]) {
      sheet.push(strToU8(`<row>${values.map(textCell).join("")}</row>`));
    },
    finish() {
      sheet.push(strToU8("</sheetData></worksheet>"), true);
      zip.end();
    },
  };
}
