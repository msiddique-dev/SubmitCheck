"""Create local, fictional ZIPs for the default SubmitCheck checklist."""

from argparse import ArgumentParser
from io import BytesIO
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas


EXPECTED_ZIP = "23F-1234_A4.zip"
FORBIDDEN = {"tools/placeholder.exe": b"Fictional test data. This text file is not an executable.\n"}
EMPTY = {"notes/draft.txt": b""}


def report_pdf() -> bytes:
    output = BytesIO()
    document = canvas.Canvas(output, pagesize=letter, invariant=1)
    document.setTitle("Data Structures - Assignment 4 demo")
    document.setAuthor("SubmitCheck fictional fixture")
    document.setFillColorRGB(0.06, 0.09, 0.16)
    document.setFont("Helvetica-Bold", 20)
    document.drawString(60, 720, "Data Structures - Assignment 4")
    document.setFont("Helvetica", 12)
    document.drawString(60, 688, "Fictional submission report")
    document.drawString(60, 660, "This example accompanies the heap and priority queue files.")
    document.drawString(60, 642, "It is a synthetic fixture for packaging checks.")
    document.showPage()
    document.save()
    return output.getvalue()


def scenarios():
    baseline = {
        "README.md": b"Fictional Data Structures submission for Sample Student 0000.\n",
        "src/heap.cpp": b"// Fictional heap implementation fixture.\n",
        "src/queue.cpp": b"// Fictional priority queue implementation fixture.\n",
        "src/tests.cpp": b"// Fictional data structures test cases.\n",
        "docs/report.pdf": report_pdf(),
    }

    def omit(*names):
        return {name: value for name, value in baseline.items() if name not in names}

    duplicate = {"notes/readme-copy.txt": baseline["README.md"]}
    yield "all-checks-passed", EXPECTED_ZIP, baseline
    yield "missing-pdf", EXPECTED_ZIP, omit("docs/report.pdf")
    yield "incorrect-name", "23F-1234_A4-draft.zip", baseline
    yield "insufficient-cpp", EXPECTED_ZIP, omit("src/tests.cpp")
    yield "forbidden-extension", EXPECTED_ZIP, baseline | FORBIDDEN
    yield "missing-folder", EXPECTED_ZIP, {
        name.replace("src/", "code/", 1) if name.startswith("src/") else name: value
        for name, value in baseline.items()
    }
    yield "empty-file", EXPECTED_ZIP, baseline | EMPTY
    yield "duplicate-content", EXPECTED_ZIP, baseline | duplicate
    yield "multiple-required", EXPECTED_ZIP, omit("docs/report.pdf", "README.md", "src/tests.cpp")
    yield "mixed-findings", EXPECTED_ZIP, omit("docs/report.pdf") | FORBIDDEN | EMPTY | duplicate


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path(__file__).parent / "validation-generated")
    root = parser.parse_args().output
    for scenario, filename, entries in scenarios():
        path = root / scenario / filename
        path.parent.mkdir(parents=True, exist_ok=True)
        if path.exists():
            print(f"Kept existing {path}")
            continue
        with ZipFile(path, "x") as archive:
            for name, contents in entries.items():
                info = ZipInfo(name, date_time=(2024, 1, 1, 0, 0, 0))
                info.create_system = 3
                info.external_attr = 0o100644 << 16
                archive.writestr(info, contents, compress_type=ZIP_DEFLATED)
        print(f"Created {path}")


if __name__ == "__main__":
    main()
