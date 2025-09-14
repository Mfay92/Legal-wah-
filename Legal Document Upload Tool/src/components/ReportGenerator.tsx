import React, { useState } from 'react';
import { Download, FileText, Settings, Eye } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Checkbox } from './ui/checkbox';
import { Switch } from './ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { toast } from 'sonner@2.0.3';

interface Document {
  id: string;
  originalName: string;
  sections?: Array<{
    id: string;
    title: string;
    content: string;
    enabled: boolean;
  }>;
}

interface ReportGeneratorProps {
  document: Document;
  serverUrl: string;
  authToken: string;
}

export function ReportGenerator({ document, serverUrl, authToken }: ReportGeneratorProps) {
  const [selectedSections, setSelectedSections] = useState<string[]>([]);
  const [format, setFormat] = useState('text');
  const [includeOriginal, setIncludeOriginal] = useState(true);
  const [includeConcise, setIncludeConcise] = useState(false);
  const [includePlain, setIncludePlain] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [reportContent, setReportContent] = useState('');

  const enabledSections = document.sections?.filter(s => s.enabled) || [];

  const handleSectionSelect = (sectionId: string, checked: boolean) => {
    if (checked) {
      setSelectedSections(prev => [...prev, sectionId]);
    } else {
      setSelectedSections(prev => prev.filter(id => id !== sectionId));
    }
  };

  const selectAllSections = () => {
    setSelectedSections(enabledSections.map(s => s.id));
  };

  const clearSelection = () => {
    setSelectedSections([]);
  };

  const generateReport = async () => {
    if (selectedSections.length === 0) {
      toast.error('Please select at least one section for the report');
      return;
    }

    if (!includeOriginal && !includeConcise && !includePlain) {
      toast.error('Please select at least one format to include');
      return;
    }

    setGenerating(true);
    try {
      const response = await fetch(`${serverUrl}/generate-report/${document.id}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          selectedSections,
          format,
          includeOriginal,
          includeConcise,
          includePlain,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Report generation failed');
      }

      setReportContent(result.content);
      toast.success('Report generated successfully!');

    } catch (error) {
      console.error('Report generation error:', error);
      toast.error(`Report generation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setGenerating(false);
    }
  };

  const downloadReport = () => {
    if (!reportContent) return;

    const blob = new Blob([reportContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${document.originalName.replace(/\.[^/.]+$/, '')}_report.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    toast.success('Report downloaded!');
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Settings className="w-5 h-5" />
            Report Configuration
          </CardTitle>
          <p className="text-sm text-gray-600">
            Customize your report by selecting sections and formats
          </p>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Section Selection */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-medium">Select Sections</h3>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={selectAllSections}>
                  Select All
                </Button>
                <Button variant="outline" size="sm" onClick={clearSelection}>
                  Clear
                </Button>
              </div>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {enabledSections.map((section) => (
                <div key={section.id} className="flex items-center space-x-2 p-3 border rounded-lg">
                  <Checkbox
                    id={`report-${section.id}`}
                    checked={selectedSections.includes(section.id)}
                    onCheckedChange={(checked) => handleSectionSelect(section.id, checked as boolean)}
                  />
                  <label htmlFor={`report-${section.id}`} className="text-sm font-medium cursor-pointer flex-1">
                    {section.title}
                  </label>
                  <span className="text-xs text-gray-500">
                    {section.content.length} chars
                  </span>
                </div>
              ))}
            </div>
            
            {selectedSections.length > 0 && (
              <p className="text-sm text-blue-600 mt-2">
                {selectedSections.length} section{selectedSections.length !== 1 ? 's' : ''} selected
              </p>
            )}
          </div>

          {/* Format Options */}
          <div>
            <h3 className="font-medium mb-3">Include Formats</h3>
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 border rounded-lg">
                <div>
                  <label className="font-medium text-sm">Original Text</label>
                  <p className="text-xs text-gray-500">Include the original document content</p>
                </div>
                <Switch
                  checked={includeOriginal}
                  onCheckedChange={setIncludeOriginal}
                />
              </div>
              
              <div className="flex items-center justify-between p-3 border rounded-lg">
                <div>
                  <label className="font-medium text-sm">Concise Version</label>
                  <p className="text-xs text-gray-500">Include summarized content</p>
                </div>
                <Switch
                  checked={includeConcise}
                  onCheckedChange={setIncludeConcise}
                />
              </div>
              
              <div className="flex items-center justify-between p-3 border rounded-lg">
                <div>
                  <label className="font-medium text-sm">Plain Language</label>
                  <p className="text-xs text-gray-500">Include simplified explanations</p>
                </div>
                <Switch
                  checked={includePlain}
                  onCheckedChange={setIncludePlain}
                />
              </div>
            </div>
          </div>

          {/* Output Format */}
          <div>
            <h3 className="font-medium mb-3">Output Format</h3>
            <Select value={format} onValueChange={setFormat}>
              <SelectTrigger>
                <SelectValue placeholder="Select format" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="text">Plain Text (.txt)</SelectItem>
                <SelectItem value="markdown">Markdown (.md)</SelectItem>
                <SelectItem value="html">HTML (.html)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Button
            onClick={generateReport}
            disabled={generating || selectedSections.length === 0}
            className="w-full"
            size="lg"
          >
            <FileText className="w-4 h-4 mr-2" />
            {generating ? 'Generating Report...' : 'Generate Custom Report'}
          </Button>
        </CardContent>
      </Card>

      {reportContent && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Eye className="w-5 h-5" />
                Generated Report
              </span>
              <Button onClick={downloadReport} variant="outline">
                <Download className="w-4 h-4 mr-2" />
                Download
              </Button>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="bg-gray-50 p-4 rounded-lg max-h-96 overflow-y-auto">
              <pre className="whitespace-pre-wrap text-sm font-mono">
                {reportContent}
              </pre>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}