const fs = require("fs");
const path = require("path");
const pdfParse = require("pdf-parse");

const PDF_DIR = path.join(
  process.env.HOME,
  "Desktop",
  "United Airlines PDFs"
);
const OUTPUT_FILE = path.join(__dirname, "..", "data", "knowledge-base.json");

function cleanTitle(filename) {
  return filename
    .replace(/\.pdf$/i, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2") // camelCase → spaced
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase()) // capitalize words
    .trim();
}

async function parsePDFs() {
  const files = fs
    .readdirSync(PDF_DIR)
    .filter((f) => f.toLowerCase().endsWith(".pdf"))
    .sort();

  console.log(`Found ${files.length} PDFs in ${PDF_DIR}\n`);

  const documents = [];

  for (const file of files) {
    const filePath = path.join(PDF_DIR, file);
    const buffer = fs.readFileSync(filePath);

    try {
      const data = await pdfParse(buffer);
      const text = data.text.trim();
      const title = cleanTitle(file);

      documents.push({
        filename: file,
        title,
        pages: data.numpages,
        content: text,
      });

      console.log(`  ✓ ${title} (${data.numpages} pages, ${text.length} chars)`);
    } catch (err) {
      console.error(`  ✗ Failed to parse ${file}: ${err.message}`);
    }
  }

  const totalChars = documents.reduce((sum, d) => sum + d.content.length, 0);
  const estimatedTokens = Math.round(totalChars / 4);

  console.log(`\n--- Summary ---`);
  console.log(`Documents: ${documents.length}`);
  console.log(`Total characters: ${totalChars.toLocaleString()}`);
  console.log(`Estimated tokens: ~${estimatedTokens.toLocaleString()}`);

  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(documents, null, 2));
  console.log(`\nSaved to ${OUTPUT_FILE}`);
}

parsePDFs().catch(console.error);
