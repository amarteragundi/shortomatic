import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import prisma from '../utils/db.js';
import { logger } from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function processDocument(documentId: string): Promise<void> {
  try {
    const document = await prisma.document.findUnique({
      where: { id: documentId }
    });

    if (!document) {
      throw new Error(`Document ${documentId} not found`);
    }

    let text = '';
    const fileBuffer = await fs.readFile(document.filePath);

    // Extract text based on file type
    switch (document.fileType) {
      case 'pdf':
        const pdfData = await pdfParse(fileBuffer);
        text = pdfData.text;
        break;
      case 'docx':
        const docxResult = await mammoth.extractRawText({ buffer: fileBuffer });
        text = docxResult.value;
        break;
      case 'txt':
        text = fileBuffer.toString('utf-8');
        break;
      default:
        throw new Error(`Unsupported file type: ${document.fileType}`);
    }

    // Chunk the text based on strategy
    const chunks = chunkText(text, document.chunkingStrategy);
    
    await prisma.document.update({
      where: { id: documentId },
      data: {
        totalChunks: chunks.length,
        processedChunks: 0
      }
    });

    logger.info(`Document ${documentId} processed into ${chunks.length} chunks`);
  } catch (error) {
    logger.error(`Error processing document ${documentId}:`, error);
    throw error;
  }
}

function chunkText(text: string, strategy: string): string[] {
  switch (strategy) {
    case 'page':
      // Split by page breaks (double newlines or page markers)
      return text.split(/\n\s*\n/).filter(chunk => chunk.trim().length > 0);
    
    case 'section':
      // Split by section headers (lines starting with # or numbered sections)
      const sections = text.split(/(?=^#{1,6}\s|^\d+\.\s)/m);
      return sections.filter(section => section.trim().length > 100); // Min 100 chars
    
    case 'semantic':
      // Simple semantic chunking - split by paragraphs, aim for ~500 words per chunk
      const paragraphs = text.split(/\n\s*\n/);
      const chunks: string[] = [];
      let currentChunk = '';
      
      for (const para of paragraphs) {
        if ((currentChunk + para).split(/\s+/).length < 500) {
          currentChunk += para + '\n\n';
        } else {
          if (currentChunk.trim()) {
            chunks.push(currentChunk.trim());
          }
          currentChunk = para + '\n\n';
        }
      }
      
      if (currentChunk.trim()) {
        chunks.push(currentChunk.trim());
      }
      
      return chunks;
    
    default:
      // Default: split by paragraphs
      return text.split(/\n\s*\n/).filter(chunk => chunk.trim().length > 0);
  }
}

export async function getDocumentChunk(documentId: string, chunkIndex: number): Promise<string | null> {
  try {
    const document = await prisma.document.findUnique({
      where: { id: documentId }
    });

    if (!document) {
      return null;
    }

    const fileBuffer = await fs.readFile(document.filePath);
    let text = '';

    switch (document.fileType) {
      case 'pdf':
        const pdfData = await pdfParse(fileBuffer);
        text = pdfData.text;
        break;
      case 'docx':
        const docxResult = await mammoth.extractRawText({ buffer: fileBuffer });
        text = docxResult.value;
        break;
      case 'txt':
        text = fileBuffer.toString('utf-8');
        break;
    }

    const chunks = chunkText(text, document.chunkingStrategy);
    return chunks[chunkIndex] || null;
  } catch (error) {
    logger.error(`Error getting document chunk ${chunkIndex} from ${documentId}:`, error);
    return null;
  }
}
