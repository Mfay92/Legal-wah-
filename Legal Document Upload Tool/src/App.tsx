import React, { useState, useCallback } from 'react';
import { Upload, FileText, Download, Settings, CheckCircle, AlertCircle, Eye, Edit3 } from 'lucide-react';
import { Button } from './components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './components/ui/card';
import { Badge } from './components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './components/ui/tabs';
import { Switch } from './components/ui/switch';
import { Checkbox } from './components/ui/checkbox';
import { Textarea } from './components/ui/textarea';
import { toast } from 'sonner@2.0.3';
import { UploadZone } from './components/UploadZone';
import { DocumentViewer } from './components/DocumentViewer';
import { SectionEditor } from './components/SectionEditor';
import { TransformationPanel } from './components/TransformationPanel';
import { ReportGenerator } from './components/ReportGenerator';
import { projectId, publicAnonKey } from './utils/supabase/info';

interface Document {
  id: string;
  originalName: string;
  fileName: string;
  fileType: string;
  size: number;
  uploadedAt: string;
  status: 'uploaded' | 'extracting' | 'extracted' | 'error';
  downloadUrl?: string;
  extractedText?: string;
  sections?: Section[];
  flaggedAreas?: FlaggedArea[];
}

interface Section {
  id: string;
  title: string;
  content: string;
  enabled: boolean;
}

interface FlaggedArea {
  section: string;
  issue: string;
  text: string;
  needsReview: boolean;
}

export default function App() {
  const [currentDocument, setCurrentDocument] = useState<Document | null>(null);
  const [uploading, setUploading] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [activeTab, setActiveTab] = useState('upload');
  const [serverStatus, setServerStatus] = useState<'checking' | 'online' | 'offline'>('checking');

  const serverUrl = `https://${projectId}.supabase.co/functions/v1/make-server-67709691`;

  // Check server connectivity on component mount
  React.useEffect(() => {
    const checkServerHealth = async () => {
      try {
        console.log('Checking server health at:', `${serverUrl}/health`);
        const response = await fetch(`${serverUrl}/health`, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${publicAnonKey}`,
          },
        });
        
        if (response.ok) {
          const result = await response.json();
          console.log('Server health check result:', result);
          setServerStatus('online');
          toast.success('Connected to server');
        } else {
          console.log('Server health check failed:', response.status);
          setServerStatus('offline');
          toast.error('Server is not responding');
        }
      } catch (error) {
        console.log('Server health check error:', error);
        setServerStatus('offline');
        toast.error('Cannot connect to server');
      }
    };

    checkServerHealth();
  }, [serverUrl]);

  const handleFileUpload = useCallback(async (file: File) => {
    setUploading(true);
    try {
      console.log('Starting file upload...');
      console.log('Server URL:', serverUrl);
      console.log('File details:', { name: file.name, type: file.type, size: file.size });
      
      const formData = new FormData();
      formData.append('file', file);

      console.log('Making fetch request to:', `${serverUrl}/upload`);
      
      const response = await fetch(`${serverUrl}/upload`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${publicAnonKey}`,
        },
        body: formData,
      });

      console.log('Response status:', response.status);
      console.log('Response headers:', Object.fromEntries(response.headers.entries()));

      const result = await response.json();
      console.log('Response data:', result);

      if (!response.ok) {
        throw new Error(result.error || 'Upload failed');
      }

      toast.success('Document uploaded successfully!');
      
      // Load the document data
      await loadDocument(result.documentId);
      setActiveTab('extract');

    } catch (error) {
      console.error('Upload error details:', error);
      
      if (error instanceof TypeError && error.message.includes('Failed to fetch')) {
        toast.error('Network error: Cannot connect to server. Please check if the backend is running.');
      } else {
        toast.error(`Upload failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    } finally {
      setUploading(false);
    }
  }, [serverUrl]);

  const loadDocument = async (documentId: string) => {
    try {
      const response = await fetch(`${serverUrl}/document/${documentId}`, {
        headers: {
          'Authorization': `Bearer ${publicAnonKey}`,
        },
      });

      const document = await response.json();

      if (!response.ok) {
        throw new Error(document.error || 'Failed to load document');
      }

      setCurrentDocument(document);
    } catch (error) {
      console.error('Load document error:', error);
      toast.error(`Failed to load document: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  const extractText = async () => {
    if (!currentDocument) return;

    setExtracting(true);
    try {
      const response = await fetch(`${serverUrl}/extract-text/${currentDocument.id}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${publicAnonKey}`,
          'Content-Type': 'application/json',
        },
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Text extraction failed');
      }

      setCurrentDocument(prev => prev ? { ...prev, ...result, status: 'extracted' } : null);
      toast.success('Text extracted successfully!');
      setActiveTab('edit');

    } catch (error) {
      console.error('Text extraction error:', error);
      toast.error(`Text extraction failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setExtracting(false);
    }
  };

  const updateSection = (sectionId: string, enabled: boolean) => {
    if (!currentDocument?.sections) return;

    const updatedSections = currentDocument.sections.map(section =>
      section.id === sectionId ? { ...section, enabled } : section
    );

    setCurrentDocument(prev => prev ? { ...prev, sections: updatedSections } : null);
  };

  const handleSectionUpdate = (sectionId: string, content: string) => {
    if (!currentDocument?.sections) return;

    const updatedSections = currentDocument.sections.map(section =>
      section.id === sectionId ? { ...section, content } : section
    );

    setCurrentDocument(prev => prev ? { ...prev, sections: updatedSections } : null);
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="mb-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 mb-2">Legal Document Processor</h1>
              <p className="text-gray-600">Upload, extract, analyze and transform legal documents with AI assistance</p>
            </div>
            <div className="flex items-center gap-2">
              <div className={`w-3 h-3 rounded-full ${
                serverStatus === 'online' ? 'bg-green-500' : 
                serverStatus === 'offline' ? 'bg-red-500' : 
                'bg-yellow-500'
              }`}></div>
              <span className="text-sm text-gray-600">
                Server: {serverStatus === 'checking' ? 'Checking...' : serverStatus}
              </span>
            </div>
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="grid w-full grid-cols-5">
            <TabsTrigger value="upload" className="flex items-center gap-2">
              <Upload className="w-4 h-4" />
              Upload
            </TabsTrigger>
            <TabsTrigger value="extract" disabled={!currentDocument} className="flex items-center gap-2">
              <FileText className="w-4 h-4" />
              Extract
            </TabsTrigger>
            <TabsTrigger value="edit" disabled={!currentDocument?.sections} className="flex items-center gap-2">
              <Edit3 className="w-4 h-4" />
              Edit
            </TabsTrigger>
            <TabsTrigger value="transform" disabled={!currentDocument?.sections} className="flex items-center gap-2">
              <Settings className="w-4 h-4" />
              Transform
            </TabsTrigger>
            <TabsTrigger value="report" disabled={!currentDocument?.sections} className="flex items-center gap-2">
              <Download className="w-4 h-4" />
              Report
            </TabsTrigger>
          </TabsList>

          <TabsContent value="upload" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Upload Legal Document</CardTitle>
                <p className="text-sm text-gray-600">
                  Supported formats: PDF, DOC, DOCX. Maximum file size: 10MB
                </p>
              </CardHeader>
              <CardContent>
                <UploadZone
                  onFileUpload={handleFileUpload}
                  uploading={uploading}
                  acceptedTypes=".pdf,.doc,.docx"
                />
                
                {currentDocument && (
                  <div className="mt-6 p-4 bg-blue-50 rounded-lg">
                    <div className="flex items-center gap-2 mb-2">
                      <CheckCircle className="w-5 h-5 text-green-600" />
                      <span className="font-medium">Document uploaded successfully</span>
                    </div>
                    <div className="text-sm text-gray-600">
                      <p><strong>File:</strong> {currentDocument.originalName}</p>
                      <p><strong>Size:</strong> {Math.round(currentDocument.size / 1024)} KB</p>
                      <p><strong>Type:</strong> {currentDocument.fileType}</p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="extract" className="space-y-6">
            {currentDocument && (
              <>
                <Card>
                  <CardHeader>
                    <CardTitle>Document Overview</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <p className="font-medium">{currentDocument.originalName}</p>
                        <p className="text-sm text-gray-600">
                          Status: <Badge variant={currentDocument.status === 'extracted' ? 'default' : 'secondary'}>
                            {currentDocument.status}
                          </Badge>
                        </p>
                      </div>
                      {currentDocument.downloadUrl && (
                        <Button asChild variant="outline">
                          <a href={currentDocument.downloadUrl} target="_blank" rel="noopener noreferrer">
                            <Eye className="w-4 h-4 mr-2" />
                            View Original
                          </a>
                        </Button>
                      )}
                    </div>

                    {currentDocument.status === 'uploaded' && (
                      <Button 
                        onClick={extractText} 
                        disabled={extracting}
                        className="w-full"
                      >
                        {extracting ? 'Extracting text...' : 'Extract Text & Analyze Document'}
                      </Button>
                    )}
                  </CardContent>
                </Card>

                {currentDocument.extractedText && (
                  <DocumentViewer document={currentDocument} />
                )}

                {currentDocument.flaggedAreas && currentDocument.flaggedAreas.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <AlertCircle className="w-5 h-5 text-amber-500" />
                        Areas Requiring Review
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        {currentDocument.flaggedAreas.map((area, index) => (
                          <div key={index} className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
                            <div className="flex items-center gap-2 mb-1">
                              <Badge variant="outline">{area.section}</Badge>
                              <span className="text-sm font-medium">{area.issue}</span>
                            </div>
                            <p className="text-sm text-gray-600 mb-2">Text: "{area.text}"</p>
                            <Textarea 
                              placeholder="Please clarify what this section should contain..."
                              className="w-full"
                              rows={2}
                            />
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}
              </>
            )}
          </TabsContent>

          <TabsContent value="edit" className="space-y-6">
            {currentDocument?.sections && (
              <SectionEditor
                sections={currentDocument.sections}
                onSectionToggle={updateSection}
                onSectionUpdate={handleSectionUpdate}
              />
            )}
          </TabsContent>

          <TabsContent value="transform" className="space-y-6">
            {currentDocument && (
              <TransformationPanel
                document={currentDocument}
                serverUrl={serverUrl}
                authToken={publicAnonKey}
              />
            )}
          </TabsContent>

          <TabsContent value="report" className="space-y-6">
            {currentDocument && (
              <ReportGenerator
                document={currentDocument}
                serverUrl={serverUrl}
                authToken={publicAnonKey}
              />
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}