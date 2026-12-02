from pathlib import PurePath

from ragservice.application.service.documentSections import sectionsFromPages, sectionsFromText
from ragservice.domain.entity.documentSection import DocumentSection
from ragservice.domain.port.documentExtractorPort import DocumentExtractionError, DocumentExtractorPort
from ragservice.infrastructure.extraction.docxExtraction import DocxExtractionError, extractDocxText
from ragservice.infrastructure.extraction.pdfExtraction import PdfExtractionError, extractPdfPages
from ragservice.infrastructure.extraction.textExtraction import TextExtractionError, extractText


class DocumentExtractor(DocumentExtractorPort):
    def extractSections(self, fileName: str, content: bytes) -> list[DocumentSection]:
        extension = PurePath(fileName).suffix.lower()
        try:
            if extension == ".pdf":
                sections = sectionsFromPages(extractPdfPages(content))
            elif extension == ".docx":
                sections = sectionsFromText(extractDocxText(content))
            else:
                sections = sectionsFromText(extractText(fileName, content))
        except (PdfExtractionError, DocxExtractionError, TextExtractionError) as error:
            raise DocumentExtractionError(str(error)) from None

        if any("\x00" in section.text for section in sections):
            raise DocumentExtractionError("O documento extraído contém caracteres nulos.")
        return sections
