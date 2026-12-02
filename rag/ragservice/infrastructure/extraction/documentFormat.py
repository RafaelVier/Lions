from io import BytesIO
from pathlib import PurePath
from xml.etree import ElementTree
from zipfile import BadZipFile, ZipFile
from zlib import error as ZipCompressionError

from ragservice.infrastructure.extraction.docxExtraction import (
    ZIP_SIGNATURE,
    DocxExtractionError,
    validateUncompressedSize,
)
from ragservice.infrastructure.extraction.pdfExtraction import PDF_SIGNATURE
from ragservice.infrastructure.extraction.textExtraction import SUPPORTED_EXTENSIONS, TextExtractionError, extractText


CONTENT_TYPE_OVERRIDE = "{http://schemas.openxmlformats.org/package/2006/content-types}Override"
DOCX_MAIN_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"


class UnsupportedDocumentFormat(ValueError):
    pass


class InvalidDocumentFormat(ValueError):
    pass


def validateDocumentFormat(fileName: str, content: bytes) -> None:
    extension = PurePath(fileName).suffix.lower()
    if extension in SUPPORTED_EXTENSIONS:
        try:
            extractText(fileName, content)
        except TextExtractionError as error:
            raise InvalidDocumentFormat(str(error)) from None
    elif extension == ".pdf":
        if not content.startswith(PDF_SIGNATURE):
            raise InvalidDocumentFormat("O arquivo PDF é inválido.")
    elif extension == ".docx":
        validateDocxFormat(content)
    else:
        raise UnsupportedDocumentFormat("Formato não suportado. Use TXT, Markdown, PDF ou DOCX.")


def validateDocxFormat(content: bytes) -> None:
    if not content.startswith(ZIP_SIGNATURE):
        raise InvalidDocumentFormat("O arquivo DOCX é inválido.")
    try:
        with ZipFile(BytesIO(content)) as archive:
            validateUncompressedSize(archive)
            names = set(archive.namelist())
            with archive.open("[Content_Types].xml") as manifest:
                contentTypes = ElementTree.parse(manifest)

            if "_rels/.rels" not in names or not any(
                entry.get("ContentType") == DOCX_MAIN_CONTENT_TYPE and entry.get("PartName", "").lstrip("/") in names
                for entry in contentTypes.iter(CONTENT_TYPE_OVERRIDE)
            ):
                raise InvalidDocumentFormat("O arquivo DOCX é inválido.")
    except (BadZipFile, UnicodeError, KeyError, RuntimeError, ElementTree.ParseError, ZipCompressionError):
        # Erros de leitura e de manifesto são rejeitados antes do cadastro.
        raise InvalidDocumentFormat("O arquivo DOCX é inválido.") from None
    except DocxExtractionError as error:
        raise InvalidDocumentFormat(str(error)) from None
