import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { logger } from "npm:hono/logger";
import { createClient } from "npm:@supabase/supabase-js";
import * as kv from "./kv_store.tsx";

// Import proper PDF parsing library
import { getDocument } from "npm:pdfjs-dist@4.0.379/legacy/build/pdf.mjs";

const app = new Hono();

// Initialize Supabase client
const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
);

// Create bucket on startup
const bucketName = 'make-67709691-legal-docs';
(async () => {
  try {
    const { data: buckets } = await supabase.storage.listBuckets();
    const bucketExists = buckets?.some(bucket => bucket.name === bucketName);
    if (!bucketExists) {
      const { error } = await supabase.storage.createBucket(bucketName, {
        public: false,
        allowedMimeTypes: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
      });
      if (error) console.log('Bucket creation error:', error);
      else console.log('Created storage bucket:', bucketName);
    }
  } catch (error) {
    console.log('Bucket setup error:', error);
  }
})();

// Enable logger
app.use('*', logger(console.log));

// Enable CORS for all routes and methods
app.use(
  "/*",
  cors({
    origin: "*",
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    exposeHeaders: ["Content-Length"],
    maxAge: 600,
  }),
);

// Health check endpoint
app.get("/make-server-67709691/health", (c) => {
  return c.json({ status: "ok" });
});

// Upload document endpoint
app.post("/make-server-67709691/upload", async (c) => {
  try {
    console.log('Upload endpoint called');
    const formData = await c.req.formData();
    const file = formData.get('file') as File;
    
    if (!file) {
      console.log('No file provided in request');
      return c.json({ error: 'No file provided' }, 400);
    }

    console.log('File received:', file.name, file.type, file.size);

    // Validate file type
    const allowedTypes = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    if (!allowedTypes.includes(file.type)) {
      console.log('Invalid file type:', file.type);
      return c.json({ error: 'Invalid file type. Please upload PDF or Word documents only.' }, 400);
    }

    // Generate unique filename
    const fileExt = file.name.split('.').pop();
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
    console.log('Generated filename:', fileName);
    
    // Upload to Supabase Storage
    const { data, error } = await supabase.storage
      .from(bucketName)
      .upload(fileName, file);

    if (error) {
      console.log('Storage upload error:', error);
      return c.json({ error: 'Failed to upload file to storage' }, 500);
    }

    console.log('File uploaded to storage successfully');

    // Create signed URL for access
    const { data: urlData } = await supabase.storage
      .from(bucketName)
      .createSignedUrl(fileName, 3600); // 1 hour expiry

    // Store document metadata
    const docId = `doc_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    const documentData = {
      id: docId,
      originalName: file.name,
      fileName: fileName,
      fileType: file.type,
      size: file.size,
      uploadedAt: new Date().toISOString(),
      status: 'uploaded',
      downloadUrl: urlData?.signedUrl
    };

    console.log('Storing document metadata:', docId);
    await kv.set(docId, documentData);

    console.log('Upload completed successfully');
    return c.json({ 
      documentId: docId,
      message: 'File uploaded successfully',
      downloadUrl: urlData?.signedUrl
    });

  } catch (error) {
    console.log('Upload endpoint error:', error);
    return c.json({ error: `Internal server error during upload: ${error.message}` }, 500);
  }
});

// Extract text from document
app.post("/make-server-67709691/extract-text/:docId", async (c) => {
  try {
    const docId = c.req.param('docId');
    console.log('Extracting text for document:', docId);
    
    const document = await kv.get(docId);
    
    if (!document) {
      console.log('Document not found:', docId);
      return c.json({ error: 'Document not found' }, 404);
    }

    console.log('Downloading file from storage:', document.fileName);
    
    // Download the file from Supabase Storage
    const { data: fileData, error: downloadError } = await supabase.storage
      .from(bucketName)
      .download(document.fileName);

    if (downloadError || !fileData) {
      console.log('Error downloading file:', downloadError);
      return c.json({ error: 'Failed to download file for processing' }, 500);
    }

    console.log('File downloaded, size:', fileData.size, 'bytes');

    let extractedText = '';
    const flaggedAreas = [];

    try {
      // Extract text based on file type
      if (document.fileType === 'application/pdf') {
        extractedText = await extractTextFromPDF(fileData);
      } else if (document.fileType === 'application/msword' || 
                 document.fileType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
        extractedText = await extractTextFromWord(fileData);
      } else {
        throw new Error('Unsupported file type for text extraction');
      }

      console.log('Extracted text length:', extractedText.length, 'characters');

      // If extraction yielded very little text, flag it for review
      if (extractedText.length < 100) {
        flaggedAreas.push({
          section: "DOCUMENT_EXTRACTION",
          issue: "Very little text extracted - document may be scanned or corrupted",
          text: extractedText.substring(0, 100),
          needsReview: true
        });
      }

      // Detect potential extraction issues
      const extractionIssues = detectExtractionIssues(extractedText);
      flaggedAreas.push(...extractionIssues);

    } catch (extractionError) {
      console.log('Text extraction failed:', extractionError);
      
      // If primary extraction fails, try OCR as fallback
      console.log('Attempting OCR extraction as fallback...');
      try {
        extractedText = await performOCRExtraction(fileData, document.fileType);
        flaggedAreas.push({
          section: "EXTRACTION_METHOD",
          issue: "Primary text extraction failed, used OCR",
          text: "Document processed with optical character recognition",
          needsReview: true
        });
      } catch (ocrError) {
        console.log('OCR extraction also failed:', ocrError);
        return c.json({ 
          error: 'Failed to extract text from document. The document may be corrupted, password-protected, or in an unsupported format.' 
        }, 500);
      }
    }

    // Enhanced section parsing
    const sections = parseTextIntoSections(extractedText);
    
    console.log('Parsed into', sections.length, 'sections');

    // Update document with extracted data
    const updatedDocument = {
      ...document,
      extractedText,
      sections,
      flaggedAreas,
      status: 'extracted'
    };

    await kv.set(docId, updatedDocument);

    console.log('Text extraction completed for:', docId);
    return c.json({
      documentId: docId,
      extractedText,
      sections,
      flaggedAreas,
      message: 'Text extracted successfully'
    });

  } catch (error) {
    console.log('Text extraction error:', error);
    return c.json({ error: `Failed to extract text from document: ${error.message}` }, 500);
  }
});

// PDF text extraction function using PDF.js
async function extractTextFromPDF(fileData: Blob): Promise<string> {
  try {
    const arrayBuffer = await fileData.arrayBuffer();
    const uint8Array = new Uint8Array(arrayBuffer);
    
    console.log('Processing PDF with PDF.js, size:', uint8Array.length, 'bytes');
    
    // Use PDF.js to properly parse the PDF
    const loadingTask = getDocument({
      data: uint8Array,
      verbosity: 0, // Reduce console output
      isEvalSupported: false,
      useSystemFonts: true
    });
    
    const pdf = await loadingTask.promise;
    console.log('PDF loaded successfully, pages:', pdf.numPages);
    
    let fullText = '';
    
    // Extract text from each page
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      try {
        console.log(`Processing page ${pageNum}/${pdf.numPages}`);
        
        const page = await pdf.getPage(pageNum);
        const textContent = await page.getTextContent();
        
        // Combine text items from this page
        const pageText = textContent.items
          .filter((item: any) => item.str && typeof item.str === 'string')
          .map((item: any) => {
            // Clean up the text item
            let text = item.str.trim();
            
            // Skip items that are just spaces or very short
            if (text.length < 2) return '';
            
            // Skip items that look like formatting artifacts
            if (isPDFArtifact(text)) return '';
            
            return text;
          })
          .filter(text => text.length > 0)
          .join(' ');
        
        if (pageText.trim()) {
          // Add page break if we have previous content
          if (fullText.length > 0) {
            fullText += '\n\n';
          }
          fullText += pageText;
          console.log(`Page ${pageNum} extracted ${pageText.length} characters`);
        }
        
        // Clean up page resources
        page.cleanup();
        
      } catch (pageError) {
        console.log(`Error processing page ${pageNum}:`, pageError);
        // Continue with other pages
      }
    }
    
    // Clean up PDF resources
    pdf.destroy();
    
    // Post-process the extracted text
    fullText = postProcessExtractedText(fullText);
    
    console.log('PDF.js extraction completed, total text length:', fullText.length);
    
    if (fullText.length < 50) {
      console.log('PDF.js yielded little text, trying fallback extraction');
      
      // Fallback to custom extraction if PDF.js didn't work well
      return await fallbackPDFExtraction(new Uint8Array(arrayBuffer));
    }
    
    return fullText;
    
  } catch (error) {
    console.log('PDF.js extraction failed:', error);
    console.log('Attempting fallback extraction method...');
    
    // Fallback to custom extraction
    try {
      const arrayBuffer = await fileData.arrayBuffer();
      return await fallbackPDFExtraction(new Uint8Array(arrayBuffer));
    } catch (fallbackError) {
      console.log('Fallback extraction also failed:', fallbackError);
      throw new Error(`PDF text extraction failed: ${error.message}`);
    }
  }
}

// Fallback PDF extraction for when PDF.js fails
async function fallbackPDFExtraction(uint8Array: Uint8Array): Promise<string> {
  console.log('Using fallback PDF extraction method');
  
  let text = '';
  const binaryString = new TextDecoder('latin1').decode(uint8Array);
  
  // Look for text content in PDF streams
  const streamPattern = /stream\s*([\s\S]*?)\s*endstream/g;
  let streamMatch;
  
  while ((streamMatch = streamPattern.exec(binaryString)) !== null) {
    const streamContent = streamMatch[1];
    
    // Try to find readable text in the stream
    const readableChunks = streamContent.match(/[A-Za-z][A-Za-z0-9\s.,;:!?'"()\[\]{}\-]{15,}/g);
    
    if (readableChunks) {
      for (const chunk of readableChunks) {
        if (isLikelyDocumentContent(chunk)) {
          text += chunk + ' ';
        }
      }
    }
  }
  
  // If we still don't have much text, try extracting from the entire PDF
  if (text.length < 100) {
    console.log('Stream extraction yielded little text, trying full document scan');
    
    // Look for text patterns throughout the document
    const textPatterns = [
      /\(([^)]{5,})\)/g,  // Text in parentheses (longer strings)
      /[A-Z][a-z]{2,}(?:\s+[A-Za-z]+){3,}/g,  // Sentence-like patterns
    ];
    
    for (const pattern of textPatterns) {
      let match;
      while ((match = pattern.exec(binaryString)) !== null) {
        const content = match[1] || match[0];
        if (content && isLikelyDocumentContent(content)) {
          text += content + ' ';
        }
      }
    }
  }
  
  text = postProcessExtractedText(text);
  
  if (text.length < 30) {
    throw new Error('Unable to extract readable text - document may be scanned, encrypted, or corrupted');
  }
  
  return text;
}

// Helper function to check if text is likely a PDF artifact
function isPDFArtifact(text: string): boolean {
  const artifacts = [
    // Common PDF metadata and structure
    /^(Type|Subtype|Contents|Resources|MediaBox|Parent|Kids|Count|First|Last)$/i,
    /^(Font|Encoding|BaseFont|Widths|FontDescriptor)$/i,
    /^(Length|Filter|DecodeParms|Width|Height|BitsPerComponent|ColorSpace)$/i,
    /^(Catalog|Pages|Page|XObject|ExtGState|ProcSet)$/i,
    
    // Object references and numbers
    /^\d+\s+\d+\s+R$/,  // "123 0 R"
    /^[\d\s\[\]<>()]+$/,  // Just numbers and brackets
    /^[0-9.]{4,}$/,  // Long sequences of numbers
    
    // PDF operators and commands
    /^(BT|ET|Td|TD|Tj|TJ|Tm|cm|q|Q|gs|rg|RG|re|f|S|s|B|b|W|w|M|l|c|v|y|h|n)$/,
    
    // Common metadata values
    /^(Producer|Creator|CreationDate|ModDate|Title|Author|Subject|Keywords)$/i,
    /Adobe|Acrobat|PDF|plug.?in/i,
  ];
  
  return artifacts.some(pattern => pattern.test(text.trim()));
}

// Helper function to check if content is likely actual document text
function isLikelyDocumentContent(content: string): boolean {
  if (!content || content.length < 5) return false;
  
  const trimmed = content.trim();
  
  // Skip if it looks like an artifact
  if (isPDFArtifact(trimmed)) return false;
  
  // Count alphabetic characters
  const alphaChars = (trimmed.match(/[A-Za-z]/g) || []).length;
  const alphaRatio = alphaChars / trimmed.length;
  
  // Should be mostly alphabetic
  if (alphaRatio < 0.6) return false;
  
  // Check for common words that indicate real content
  const commonWords = [
    'the', 'and', 'or', 'of', 'to', 'in', 'for', 'is', 'as', 'by', 'with', 'from',
    'that', 'this', 'shall', 'will', 'may', 'agreement', 'contract', 'party',
    'section', 'article', 'clause', 'whereas', 'therefore', 'herein', 'thereof'
  ];
  
  const lowerContent = trimmed.toLowerCase();
  const hasCommonWords = commonWords.some(word => lowerContent.includes(word));
  
  // Check for sentence structure
  const hasPunctuation = /[.!?;:]/.test(trimmed);
  const hasCapitalization = /[A-Z]/.test(trimmed);
  
  return hasCommonWords || (hasPunctuation && hasCapitalization && trimmed.length > 20);
}

// Post-process extracted text to improve readability
function postProcessExtractedText(text: string): string {
  return text
    // Normalize whitespace
    .replace(/\s+/g, ' ')
    
    // Add line breaks after sentences
    .replace(/([.!?])\s*([A-Z])/g, '$1\n$2')
    
    // Add line breaks before section headers (numbers or caps)
    .replace(/\s+(\d+\.\s*[A-Z][^.]*)/g, '\n\n$1')
    .replace(/\s+([A-Z][A-Z\s]{5,}[A-Z])/g, '\n\n$1')
    
    // Add line breaks before "WHEREAS", "NOW THEREFORE", etc.
    .replace(/\s+(WHEREAS|NOW THEREFORE|IN WITNESS WHEREOF|ARTICLE|SECTION)/g, '\n\n$1')
    
    // Clean up multiple line breaks
    .replace(/\n{3,}/g, '\n\n')
    
    // Trim
    .trim();
}

// Word document text extraction function
async function extractTextFromWord(fileData: Blob): Promise<string> {
  try {
    const arrayBuffer = await fileData.arrayBuffer();
    const uint8Array = new Uint8Array(arrayBuffer);
    
    console.log('Processing Word document, size:', uint8Array.length, 'bytes');
    
    let text = '';
    
    // Check if it's a DOCX file (ZIP signature: 0x50, 0x4B)
    if (uint8Array[0] === 0x50 && uint8Array[1] === 0x4B) {
      console.log('Detected DOCX format (ZIP-based)');
      
      // Convert to string safely for DOCX processing
      let binaryString = '';
      try {
        binaryString = new TextDecoder('utf-8', { fatal: false }).decode(uint8Array);
      } catch (decodingError) {
        console.log('UTF-8 decoding failed for DOCX, trying latin1');
        binaryString = new TextDecoder('latin1').decode(uint8Array);
      }
      
      // Look for XML text content patterns - simplified and safer
      const textElements = binaryString.match(/<w:t[^>]*>([^<]+)<\/w:t>/g);
      if (textElements) {
        console.log('Found', textElements.length, 'text elements');
        for (const element of textElements) {
          const content = element.replace(/<w:t[^>]*>/, '').replace(/<\/w:t>/, '');
          if (content && content.trim().length > 0) {
            text += content + ' ';
          }
        }
      }
      
      // Fallback: look for any text between XML tags
      if (text.length < 50) {
        console.log('Primary DOCX extraction yielded little text, trying broader patterns');
        const allXmlText = binaryString.match(/>([^<]+)</g);
        if (allXmlText) {
          for (const match of allXmlText) {
            const content = match.replace(/^>/, '').replace(/<$/, '').trim();
            // Filter out XML artifacts and keep actual readable content
            if (content && content.length > 2 && /[A-Za-z]/.test(content) && !content.includes('xml') && !content.includes('word/')) {
              text += content + ' ';
            }
          }
        }
      }
      
    } else {
      console.log('Detected DOC format (binary)');
      
      // Handle DOC files more carefully
      let binaryString = '';
      try {
        binaryString = new TextDecoder('utf-8', { fatal: false }).decode(uint8Array);
      } catch (decodingError) {
        console.log('UTF-8 decoding failed for DOC, trying windows-1252');
        binaryString = new TextDecoder('latin1').decode(uint8Array);
      }
      
      // Extract readable text sequences from DOC format
      // Look for sequences of printable characters
      const readablePatterns = [
        /[A-Za-z][A-Za-z0-9\s.,;:!?()\[\]{}'"\-]{15,}/g,
        /[A-Z][A-Z\s]{5,}[A-Za-z0-9\s.,;:!?()\[\]{}'"\-]{10,}/g
      ];
      
      for (const pattern of readablePatterns) {
        const matches = binaryString.match(pattern);
        if (matches) {
          console.log(`Found ${matches.length} readable sequences`);
          for (const match of matches) {
            // Filter out sequences that are likely binary artifacts
            const words = match.split(/\s+/).filter(word => word.length > 1);
            const validWords = words.filter(word => /^[A-Za-z][A-Za-z0-9]*$/.test(word));
            
            // If at least 40% of words are valid, include the text
            if (validWords.length > words.length * 0.4 && match.length > 20) {
              text += match + ' ';
            }
          }
        }
      }
    }

    // Clean up extracted text
    text = text
      .replace(/\s+/g, ' ')
      .replace(/([.!?])\s*([A-Z])/g, '$1\n$2') // Add line breaks after sentences
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#(\d+);/g, (match, code) => {
        try {
          const charCode = parseInt(code);
          return charCode > 31 && charCode < 127 ? String.fromCharCode(charCode) : ' ';
        } catch {
          return ' ';
        }
      })
      .trim();

    console.log('Word extraction completed, final text length:', text.length);
    
    if (text.length < 20) {
      throw new Error('Very little text could be extracted from this Word document');
    }
    
    return text;
    
  } catch (error) {
    console.log('Word extraction error:', error);
    throw new Error(`Word document text extraction failed: ${error.message}`);
  }
}

// OCR extraction fallback
async function performOCRExtraction(fileData: Blob, fileType: string): Promise<string> {
  console.log('OCR extraction not yet implemented - would use Tesseract.js or similar');
  
  // Placeholder for OCR implementation
  // In a real implementation, you would:
  // 1. Convert PDF/Word to images
  // 2. Use OCR library like Tesseract.js
  // 3. Extract text from images
  
  throw new Error('OCR extraction not yet implemented');
}

// Detect potential extraction issues
function detectExtractionIssues(text: string): Array<any> {
  const issues = [];
  
  try {
    // Check for garbled text (high ratio of special characters)
    const specialChars = text.match(/[^\w\s.,;:!?()\[\]{}'"\-$%&@#*+=/<>~`]/g) || [];
    const specialCharRatio = specialChars.length / Math.max(text.length, 1);
    
    if (specialCharRatio > 0.3) {
      issues.push({
        section: "TEXT_QUALITY",
        issue: "High ratio of special characters detected - text may be garbled",
        text: text.substring(0, 100) + (text.length > 100 ? "..." : ""),
        needsReview: true
      });
    }
    
    // Check for repeated characters (indication of extraction artifacts)
    const repeatedChars = text.match(/(.)\1{10,}/g);
    if (repeatedChars && repeatedChars.length > 0) {
      issues.push({
        section: "TEXT_ARTIFACTS",
        issue: "Repeated character sequences found - may indicate extraction artifacts",
        text: repeatedChars.slice(0, 3).join(', ') + (repeatedChars.length > 3 ? '...' : ''),
        needsReview: true
      });
    }
    
    // Check for very short paragraphs (might indicate missing content)
    const paragraphs = text.split('\n').filter(p => p.trim().length > 0);
    const shortParagraphs = paragraphs.filter(p => p.trim().length < 20);
    
    if (paragraphs.length > 5 && shortParagraphs.length > paragraphs.length * 0.7) {
      issues.push({
        section: "CONTENT_STRUCTURE",
        issue: "Many short text fragments found - content may be incomplete",
        text: `${shortParagraphs.length} short fragments out of ${paragraphs.length} total`,
        needsReview: true
      });
    }
    
    // Check if text looks like mostly binary or encoding artifacts
    const readableWords = text.match(/\b[A-Za-z]{2,}\b/g) || [];
    const totalChars = text.replace(/\s/g, '').length;
    const readableCharRatio = readableWords.join('').length / Math.max(totalChars, 1);
    
    if (readableCharRatio < 0.3 && text.length > 50) {
      issues.push({
        section: "ENCODING_ISSUES",
        issue: "Text appears to contain encoding artifacts or binary data",
        text: `Only ${Math.round(readableCharRatio * 100)}% of text appears readable`,
        needsReview: true
      });
    }
    
  } catch (error) {
    console.log('Error detecting extraction issues:', error);
    issues.push({
      section: "ANALYSIS_ERROR",
      issue: "Could not analyze text quality due to processing error",
      text: "Manual review recommended",
      needsReview: true
    });
  }
  
  return issues;
}

// Get document data
app.get("/make-server-67709691/document/:docId", async (c) => {
  try {
    const docId = c.req.param('docId');
    const document = await kv.get(docId);
    
    if (!document) {
      return c.json({ error: 'Document not found' }, 404);
    }

    // Refresh signed URL if needed
    if (document.fileName) {
      const { data: urlData } = await supabase.storage
        .from(bucketName)
        .createSignedUrl(document.fileName, 3600);
      
      document.downloadUrl = urlData?.signedUrl;
    }

    return c.json(document);
  } catch (error) {
    console.log('Get document error:', error);
    return c.json({ error: `Failed to retrieve document: ${error.message}` }, 500);
  }
});

// Transform document text
app.post("/make-server-67709691/transform/:docId", async (c) => {
  try {
    const docId = c.req.param('docId');
    const { type, sections } = await c.req.json();
    
    const document = await kv.get(docId);
    if (!document) {
      return c.json({ error: 'Document not found' }, 404);
    }

    let transformedText = '';
    
    // Simulate text transformation based on type
    if (type === 'concise') {
      transformedText = `CONCISE VERSION - ${document.originalName}

Key Terms:
• Parties: [LANDLORD] and [TENANT]
• Property: [ADDRESS]
• Term: [START] to [END DATE]
• Rent: $[AMOUNT]/month, due [DAY]
• Deposit: $[AMOUNT]
• Notice: [DAYS] days required`;

    } else if (type === 'plain') {
      transformedText = `PLAIN LANGUAGE VERSION - ${document.originalName}

This is a rental agreement between the property owner and the person renting.

What you're renting:
The property at [ADDRESS] including parking and storage.

How long:
From [START DATE] to [END DATE]

What you pay:
• $[AMOUNT] every month
• Due on the [DAY] of each month
• $[FEE] late fee if you're late

Security deposit:
• You pay $[AMOUNT] upfront
• You get it back when you move out if there's no damage

Who fixes what:
• You: Keep it clean, fix small things
• Owner: Fix big problems, heating/cooling`;

    } else if (type === 'both') {
      transformedText = `CONCISE + PLAIN LANGUAGE VERSION

SUMMARY:
Rental agreement for [ADDRESS] from [START] to [END].
Rent: $[AMOUNT]/month. Deposit: $[AMOUNT].

IN PLAIN TERMS:
This document says you can live in the property by paying monthly rent.
You must follow the rules and take care of the place.`;
    }

    // Store transformation
    const transformationId = `transform_${Date.now()}`;
    await kv.set(`${docId}_${transformationId}`, {
      documentId: docId,
      type,
      selectedSections: sections,
      transformedText,
      createdAt: new Date().toISOString()
    });

    return c.json({
      transformationId,
      transformedText,
      message: 'Document transformed successfully'
    });

  } catch (error) {
    console.log('Document transformation error:', error);
    return c.json({ error: `Failed to transform document: ${error.message}` }, 500);
  }
});

// Generate custom report
app.post("/make-server-67709691/generate-report/:docId", async (c) => {
  try {
    const docId = c.req.param('docId');
    const { selectedSections, format, includeOriginal, includeConcise, includePlain } = await c.req.json();
    
    const document = await kv.get(docId);
    if (!document) {
      return c.json({ error: 'Document not found' }, 404);
    }

    let report = `CUSTOM REPORT - ${document.originalName}\nGenerated: ${new Date().toLocaleDateString()}\n\n`;

    selectedSections.forEach((sectionId: string) => {
      const section = document.sections?.find((s: any) => s.id === sectionId);
      if (section) {
        report += `${section.title.toUpperCase()}\n${'='.repeat(section.title.length)}\n\n`;
        
        if (includeOriginal) {
          report += `Original:\n${section.content}\n\n`;
        }
        
        if (includeConcise) {
          report += `Concise: ${section.title} - Key points summarized\n\n`;
        }
        
        if (includePlain) {
          report += `Plain Language: Simple explanation of ${section.title}\n\n`;
        }
        
        report += '---\n\n';
      }
    });

    // Store report
    const reportId = `report_${Date.now()}`;
    await kv.set(`${docId}_${reportId}`, {
      documentId: docId,
      reportId,
      content: report,
      format,
      settings: { includeOriginal, includeConcise, includePlain },
      createdAt: new Date().toISOString()
    });

    return c.json({
      reportId,
      content: report,
      message: 'Report generated successfully'
    });

  } catch (error) {
    console.log('Report generation error:', error);
    return c.json({ error: `Failed to generate report: ${error.message}` }, 500);
  }
});

// Enhanced function to parse text into sections
function parseTextIntoSections(text: string) {
  const lines = text.split('\n').map(line => line.trim()).filter(line => line.length > 0);
  const sections = [];
  let currentSection = null;
  let sectionCounter = 0;
  let buffer = []; // Buffer for content that doesn't belong to a section yet

  // Enhanced patterns for detecting section headers
  const sectionPatterns = [
    // Numbered sections: "1.", "1.1", "Article 1", etc.
    /^(\d+\.?\d*\.?)\s*(.+)$/,
    // Letter sections: "A.", "(a)", etc.
    /^(\(?[A-Za-z][\).])\s*(.+)$/,
    // Roman numerals: "I.", "II.", etc.
    /^([IVX]+\.)\s*(.+)$/,
    // Article/Section/Chapter patterns
    /^(ARTICLE|SECTION|CHAPTER|PART|CLAUSE|SCHEDULE|EXHIBIT|APPENDIX)\s*(\d+|[A-Z]+)[\s:](.+)$/i,
    // All caps headings (but not too long to avoid false positives)
    /^([A-Z][A-Z\s&-]{2,40})$/,
    // Legal document specific headers
    /^(WHEREAS|NOW THEREFORE|IN WITNESS WHEREOF|DEFINITIONS|RECITALS|PARTIES|PREMISES|TERMS|CONDITIONS|REPRESENTATIONS|WARRANTIES|COVENANTS|TERMINATION|DEFAULT|REMEDIES|GOVERNING LAW|DISPUTE RESOLUTION|MISCELLANEOUS|ENTIRE AGREEMENT)$/i
  ];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let isHeader = false;
    let headerText = '';
    let sectionNumber = '';

    // Check against all section patterns
    for (const pattern of sectionPatterns) {
      const match = line.match(pattern);
      if (match) {
        isHeader = true;
        if (match.length >= 3) {
          sectionNumber = match[1];
          headerText = match[2] || match[3] || match[1];
        } else if (match.length === 2) {
          headerText = match[1];
        } else {
          headerText = line;
        }
        break;
      }
    }

    // Additional heuristics for headers
    if (!isHeader) {
      // Check if line looks like a header based on context
      const nextLine = i + 1 < lines.length ? lines[i + 1] : '';
      const prevLine = i > 0 ? lines[i - 1] : '';
      
      // Line followed by dashes or equals (common header underlining)
      if (nextLine.match(/^[-=_]{3,}$/)) {
        isHeader = true;
        headerText = line;
      }
      
      // Short line in all caps between content
      else if (line.length < 50 && line === line.toUpperCase() && 
               line.match(/^[A-Z\s&-]+$/) && 
               !line.match(/^\$/) && 
               prevLine.length > 20 && nextLine.length > 20) {
        isHeader = true;
        headerText = line;
      }
      
      // Lines that start with common legal section keywords
      else if (line.match(/^(BACKGROUND|PURPOSE|SCOPE|DEFINITIONS|OBLIGATIONS|RIGHTS|LIABILITIES|INDEMNIFICATION|CONFIDENTIALITY|NON-DISCLOSURE|PAYMENT|FEES|INTELLECTUAL PROPERTY|LIMITATION OF LIABILITY|FORCE MAJEURE|ASSIGNMENT|MODIFICATION|SEVERABILITY|COUNTERPARTS|ELECTRONIC SIGNATURES)/i)) {
        isHeader = true;
        headerText = line;
      }
    }

    if (isHeader) {
      // Save previous section with any buffered content
      if (currentSection) {
        if (buffer.length > 0) {
          currentSection.content += (currentSection.content ? '\n' : '') + buffer.join('\n');
          buffer = [];
        }
        
        // Only add section if it has meaningful content
        if (currentSection.content.trim().length > 10) {
          sections.push(currentSection);
        }
      }
      
      // Start new section
      currentSection = {
        id: `section_${++sectionCounter}`,
        title: headerText.trim(),
        content: '',
        enabled: true,
        sectionNumber: sectionNumber.trim()
      };
      
      // Skip underline if present
      if (i + 1 < lines.length && lines[i + 1].match(/^[-=_]{3,}$/)) {
        i++; // Skip the underline
      }
      
    } else if (line.length > 0) {
      // Add to buffer or current section
      if (currentSection) {
        currentSection.content += (currentSection.content ? '\n' : '') + line;
      } else {
        buffer.push(line);
      }
    }
  }
  
  // Handle final section
  if (currentSection) {
    if (buffer.length > 0) {
      currentSection.content += (currentSection.content ? '\n' : '') + buffer.join('\n');
    }
    if (currentSection.content.trim().length > 10) {
      sections.push(currentSection);
    }
  }
  
  // If we have buffered content but no sections, create a general section
  if (sections.length === 0 && buffer.length > 0) {
    sections.push({
      id: 'section_1',
      title: 'Document Content',
      content: buffer.join('\n'),
      enabled: true,
      sectionNumber: ''
    });
  }
  
  // Post-process sections to improve titles and merge very small sections
  const processedSections = [];
  for (let i = 0; i < sections.length; i++) {
    const section = sections[i];
    
    // Clean up title
    section.title = section.title
      .replace(/^[\d\.\)\(\s]+/, '') // Remove leading numbers/punctuation
      .replace(/[\s:]+$/, '') // Remove trailing colons/spaces
      .trim();
    
    // If title is too generic or empty, try to infer from content
    if (!section.title || section.title.length < 3) {
      const firstSentence = section.content.split(/[.!?]/)[0];
      if (firstSentence && firstSentence.length < 50) {
        section.title = firstSentence.trim();
      } else {
        section.title = `Section ${i + 1}`;
      }
    }
    
    // Merge very small sections with the next one
    if (section.content.length < 50 && i + 1 < sections.length) {
      sections[i + 1].content = section.content + '\n\n' + sections[i + 1].content;
      continue; // Skip adding this section
    }
    
    processedSections.push(section);
  }
  
  console.log(`Parsed ${processedSections.length} sections from text`);
  return processedSections;
}

Deno.serve(app.fetch);