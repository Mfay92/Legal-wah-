import React, { useState } from 'react';
import { Edit3, Eye, EyeOff, Save } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Switch } from './ui/switch';
import { Button } from './ui/button';
import { Textarea } from './ui/textarea';
import { Badge } from './ui/badge';

interface Section {
  id: string;
  title: string;
  content: string;
  enabled: boolean;
}

interface SectionEditorProps {
  sections: Section[];
  onSectionToggle: (sectionId: string, enabled: boolean) => void;
  onSectionUpdate: (sectionId: string, content: string) => void;
}

export function SectionEditor({ sections, onSectionToggle, onSectionUpdate }: SectionEditorProps) {
  const [editingSection, setEditingSection] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');

  const handleEdit = (section: Section) => {
    setEditingSection(section.id);
    setEditContent(section.content);
  };

  const handleSave = () => {
    if (editingSection) {
      onSectionUpdate(editingSection, editContent);
      setEditingSection(null);
      setEditContent('');
    }
  };

  const handleCancel = () => {
    setEditingSection(null);
    setEditContent('');
  };

  const enabledSections = sections.filter(s => s.enabled);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Section Management</CardTitle>
          <p className="text-sm text-gray-600">
            Toggle sections on/off and edit content. {enabledSections.length} of {sections.length} sections enabled.
          </p>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {sections.map((section) => (
              <div key={section.id} className="border rounded-lg p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <Switch
                      checked={section.enabled}
                      onCheckedChange={(enabled) => onSectionToggle(section.id, enabled)}
                    />
                    <div>
                      <h3 className="font-medium">{section.title}</h3>
                      <p className="text-xs text-gray-500">
                        {section.content.length} characters
                      </p>
                    </div>
                    <Badge variant={section.enabled ? 'default' : 'secondary'}>
                      {section.enabled ? 'Enabled' : 'Disabled'}
                    </Badge>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    {section.enabled && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleEdit(section)}
                        disabled={editingSection === section.id}
                      >
                        <Edit3 className="w-4 h-4 mr-1" />
                        Edit
                      </Button>
                    )}
                  </div>
                </div>

                {editingSection === section.id ? (
                  <div className="space-y-3">
                    <Textarea
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      className="min-h-32"
                      placeholder="Edit section content..."
                    />
                    <div className="flex gap-2">
                      <Button size="sm" onClick={handleSave}>
                        <Save className="w-4 h-4 mr-1" />
                        Save
                      </Button>
                      <Button variant="outline" size="sm" onClick={handleCancel}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className={`text-sm ${section.enabled ? 'text-gray-700' : 'text-gray-400'}`}>
                    <p className="line-clamp-4">{section.content}</p>
                    {!section.enabled && (
                      <div className="flex items-center gap-1 mt-2">
                        <EyeOff className="w-4 h-4" />
                        <span className="text-xs">Section disabled</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Preview Enabled Sections</CardTitle>
          <p className="text-sm text-gray-600">
            This shows how your document will appear with current section selections
          </p>
        </CardHeader>
        <CardContent>
          <div className="bg-gray-50 p-4 rounded-lg max-h-96 overflow-y-auto">
            {enabledSections.length === 0 ? (
              <p className="text-gray-500 text-center py-8">
                No sections enabled. Toggle sections above to see preview.
              </p>
            ) : (
              <div className="space-y-4">
                {enabledSections.map((section) => (
                  <div key={section.id}>
                    <h3 className="font-semibold text-sm mb-2 text-blue-700">
                      {section.title.toUpperCase()}
                    </h3>
                    <p className="text-sm text-gray-700 mb-4 whitespace-pre-wrap">
                      {section.content}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}