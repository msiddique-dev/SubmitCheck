"""Generate fictional assignment PDFs for SubmitCheck's text extraction demos."""

from argparse import ArgumentParser
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas


def text_page(document, title, lines):
    document.setFillColor(colors.HexColor('#3730a3'))
    document.setFont('Helvetica-Bold', 20)
    document.drawString(52, 728, title)
    document.setFillColor(colors.HexColor('#0f172a'))
    document.setFont('Helvetica', 12)
    for index, line in enumerate(lines):
        document.drawString(52, 676 - index * 22, line)
    document.showPage()


def scanned_page(document):
    image = Image.new('RGB', (1152, 360), 'white')
    draw = ImageDraw.Draw(image)
    draw.text((25, 30), 'Fictional scanned assignment', fill='#3730a3', font=ImageFont.load_default(size=36))
    draw.text((25, 105), 'Include README.md.', fill='#0f172a', font=ImageFont.load_default(size=28))
    document.drawImage(ImageReader(image), 42, 550, width=528, height=165)
    document.showPage()


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=Path(__file__).parent / 'pdf-generated')
    output = parser.parse_args().output
    output.mkdir(parents=True, exist_ok=True)

    scenarios = {
        'straightforward': [('Packaging requirements', [
            'Name the ZIP as 23F-1234_A4.zip.', 'Include README.md.', 'Include a .pdf file.',
            'Include at least 3 .cpp files.', 'Include at most 6 .cpp files.', 'Maximum ZIP size: 10 MB.',
            'Do not include .exe files.', 'Include the folder src.', 'No empty files.', 'No duplicate files.',
        ])],
        'multiple-pages': [('Submission checklist', ['Include README.md.', 'Include at least 3 .cpp files.']),
                           ('Additional instructions', ['Maximum ZIP size: 2 MiB.', 'Include the folder src.'])],
        'missing-instructions': [('Course reading', ['Read the chapter on sorting algorithms.', 'Discuss the examples in class.'])],
        'ambiguous-filename': [('Assignment 4', ['Name the ZIP as <roll_number>_A4.zip.', 'Include README.md.', 'Include a .pdf file.'])],
        'conflicting-counts': [('Check with the instructor', ['Include at least 4 .cpp files.', 'Include at most 2 .cpp files.'])],
        'unsupported-instructions': [('Alternate formats', ['Submit a ZIP or a TAR archive.', 'Sign the declaration by hand.', 'Upload before Friday.'])],
        'scanned': [],
        'mixed-pages': [('First page has text', ['Include README.md.'])],
    }
    for name, pages in scenarios.items():
        file = output / f'{name}.pdf'
        if file.exists():
            print(f'Kept existing {file}')
            continue
        document = canvas.Canvas(str(file), pagesize=letter, invariant=1)
        document.setAuthor('SubmitCheck fictional fixture')
        document.setTitle(f'Fictional assignment - {name}')
        for title, lines in pages:
            text_page(document, title, lines)
        if name in ('scanned', 'mixed-pages'):
            scanned_page(document)
        document.save()
        print(f'Created {file}')


if __name__ == '__main__':
    main()
