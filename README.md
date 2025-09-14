# Legal Document Processor

A professional-grade legal document processing tool that allows users to upload, extract, analyze, and transform legal documents with AI assistance. Built with React, Tailwind CSS, and Supabase for a complete full-stack experience.

## 🚀 Features

### Document Upload & Processing
- **Drag & Drop Interface**: Intuitive file upload supporting PDF, DOC, and DOCX formats
- **Professional Text Extraction**: Advanced PDF.js integration with intelligent fallbacks for comprehensive content extraction
- **OCR Support**: Handles both text-based and scanned documents
- **File Storage**: Secure document storage via Supabase

### Intelligent Analysis
- **Section Detection**: Automatically breaks documents into logical sections with headings
- **Quality Flagging**: Identifies areas where extraction struggled and flags them for user review
- **Legal Document Awareness**: Optimized processing for common legal document types (SLAs, lease agreements, tenancy agreements, etc.)

### Content Management
- **Section Toggle**: Enable/disable specific document sections
- **Inline Editing**: Edit extracted content directly within the interface
- **Content Transformation**: Convert documents to concise or plain language versions
- **Custom Reports**: Generate tailored reports by selecting specific sections and formatting preferences

### Real-time Processing
- **Live Status Updates**: Real-time feedback on upload and processing status
- **Server Health Monitoring**: Built-in connectivity checking and error handling
- **Progress Tracking**: Visual indicators for each processing stage

## 🛠️ Technology Stack

### Frontend
- **React 18** with TypeScript
- **Tailwind CSS v4** for styling
- **Shadcn/UI** component library
- **Lucide React** for icons
- **PDF.js** for document parsing
- **React Hook Form** for form management

### Backend
- **Supabase** for database and authentication
- **Supabase Edge Functions** with Hono web server
- **Supabase Storage** for file management
- **Key-Value Store** for document metadata

### Development Tools
- **Vite** for build tooling
- **ESLint** and **Prettier** for code quality
- **TypeScript** for type safety

## 📦 Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/yourusername/legal-document-processor.git
   cd legal-document-processor
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up Supabase**
   - Create a new Supabase project
   - Copy your project URL and anon key
   - Update `/utils/supabase/info.tsx` with your credentials

4. **Deploy Supabase functions**
   ```bash
   supabase functions deploy make-server-67709691
   ```

5. **Start the development server**
   ```bash
   npm run dev
   ```

## 🔧 Configuration

### Environment Variables
The application requires the following Supabase credentials:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SUPABASE_DB_URL`

### File Upload Limits
- Maximum file size: 10MB
- Supported formats: PDF, DOC, DOCX
- Storage: Private Supabase buckets with signed URLs

## 📖 Usage

### 1. Upload Document
- Navigate to the Upload tab
- Drag and drop your legal document or click to browse
- Wait for successful upload confirmation

### 2. Extract Content
- Switch to the Extract tab after upload
- Click "Extract Text & Analyze Document"
- Review any flagged areas that need attention

### 3. Edit Sections
- Use the Edit tab to toggle sections on/off
- Click on any section to edit content inline
- Changes are saved automatically

### 4. Transform Content
- Access the Transform tab for AI-powered transformations
- Choose between concise and plain language versions
- Apply transformations to selected sections

### 5. Generate Reports
- Go to the Report tab to create custom outputs
- Select which sections to include
- Choose your preferred format and download

## 🏗️ Project Structure

```
├── components/
│   ├── ui/                     # Shadcn/UI components
│   ├── DocumentViewer.tsx      # Document display and preview
│   ├── SectionEditor.tsx       # Section management interface
│   ├── TransformationPanel.tsx # AI transformation controls
│   ├── ReportGenerator.tsx     # Report creation interface
│   └── UploadZone.tsx          # File upload component
├── supabase/functions/server/  # Backend API routes
├── styles/                     # Global CSS and Tailwind config
├── utils/                      # Utility functions and Supabase client
└── App.tsx                     # Main application component
```

## 🔐 Security

- All documents are stored in private Supabase buckets
- File access is controlled via signed URLs
- Server-side validation for all uploads
- No client-side exposure of service role keys

## 🧪 Testing the Application

### Basic Workflow Test
1. Upload a sample legal document (PDF recommended)
2. Verify successful text extraction
3. Test section toggling and editing
4. Try content transformation features
5. Generate and download a custom report

### Error Handling Test
- Test with unsupported file formats
- Try uploading files exceeding size limits
- Verify network error handling when server is offline

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Development Guidelines
- Follow the existing code style and TypeScript conventions
- Use the provided Shadcn/UI components when possible
- Ensure responsive design for mobile and desktop
- Add proper error handling and user feedback
- Test new features thoroughly before submitting

## 📝 Known Issues & Limitations

- Large documents (>10MB) are not currently supported
- OCR processing may take longer for scanned documents with poor image quality
- Some complex PDF layouts may require manual review of extracted sections

## 🗺️ Roadmap

- [ ] Support for additional file formats (RTF, TXT)
- [ ] Batch document processing
- [ ] Advanced AI analysis and insights
- [ ] Integration with legal databases
- [ ] Multi-language support
- [ ] Advanced export formats (Word, HTML)

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🆘 Support

If you encounter any issues or have questions:

1. Check the [Issues](https://github.com/yourusername/legal-document-processor/issues) page
2. Create a new issue with detailed information about your problem
3. Include error messages, browser information, and steps to reproduce

## 🙏 Acknowledgments

- Built with [Supabase](https://supabase.com) for backend infrastructure
- PDF processing powered by [PDF.js](https://mozilla.github.io/pdf.js/)
- UI components from [Shadcn/UI](https://ui.shadcn.com/)
- Icons by [Lucide](https://lucide.dev/)

---

**Note**: This is a standalone testing version of a larger application. The tool is designed for prototyping and demonstration purposes. For production use, additional security measures and scalability considerations should be implemented.
