import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Shield, ArrowLeft, Loader2, Trash2, Users, FileText, Plus, Image as ImageIcon, BookOpen, Award, HelpCircle } from 'lucide-react';
import { collection, query, orderBy, getDocs, deleteDoc, doc, addDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage, handleFirestoreError, OperationType } from '../firebase';
import { UserRoleData } from '../App';

interface AdminResult {
  id: string;
  name: string;
  score: number;
  totalQuestions: number;
  createdAt: string;
}

interface ContentItem {
  id: string;
  type: 'ad' | 'pdf' | 'note' | 'paper';
  title: string;
  description?: string;
  url: string;
  createdAt: string;
}

interface Certificate {
  id: string;
  userId: string;
  title: string;
  url: string;
  createdAt: string;
}

interface UserData {
  id: string;
  name: string;
  contact: string;
  role: string;
  isBanned?: boolean;
  class?: string;
  createdAt?: string;
}

interface ComplaintData {
  id: string;
  userId: string;
  userName: string;
  title: string;
  description: string;
  status: string;
  createdAt: string;
}

interface QuestionData {
  id: string;
  text: string;
  options: string[];
  correctAnswerIndex: number;
  createdAt: string;
}

const compressImageToBase64 = (file: File, maxWidth = 800, quality = 0.6): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(event.target?.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.onerror = (error) => reject(error);
    };
    reader.onerror = (error) => reject(error);
  });
};

export const AdminScreen: React.FC<{ userRoleData: UserRoleData; onBack: () => void }> = ({ userRoleData, onBack }) => {
  const [activeTab, setActiveTab] = useState<'results' | 'content' | 'certificates' | 'users' | 'questions' | 'complaints'>('results');
  const [results, setResults] = useState<AdminResult[]>([]);
  const [contents, setContents] = useState<ContentItem[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [usersList, setUsersList] = useState<UserData[]>([]);
  const [questionsList, setQuestionsList] = useState<QuestionData[]>([]);
  const [complaintsList, setComplaintsList] = useState<ComplaintData[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Form states
  const [newItemType, setNewItemType] = useState<'ad' | 'pdf' | 'note' | 'paper'>('pdf');
  const [newItemTitle, setNewItemTitle] = useState('');
  const [newItemDesc, setNewItemDesc] = useState('');
  const [newItemUrl, setNewItemUrl] = useState('');
  const [newItemFile, setNewItemFile] = useState<File | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [newCertUserId, setNewCertUserId] = useState('');
  const [newCertTitle, setNewCertTitle] = useState('');
  const [newCertFile, setNewCertFile] = useState<File | null>(null);
  const [isAddingCert, setIsAddingCert] = useState(false);

  const [newQText, setNewQText] = useState('');
  const [newQOpt1, setNewQOpt1] = useState('');
  const [newQOpt2, setNewQOpt2] = useState('');
  const [newQOpt3, setNewQOpt3] = useState('');
  const [newQOpt4, setNewQOpt4] = useState('');
  const [newQCorrect, setNewQCorrect] = useState(0);
  const [isAddingQ, setIsAddingQ] = useState(false);
  const [draftQuestions, setDraftQuestions] = useState<{text: string, options: string[], correctAnswerIndex: number}[]>([]);

  const [userSearchTerm, setUserSearchTerm] = useState('');
  const [teacherEmail, setTeacherEmail] = useState('');
  const [monitorEmail, setMonitorEmail] = useState('');

  const fetchData = async () => {
    setLoading(true);
    try {
      // Fetch Results (Everyone who is admin/teacher/monitor can access)
      const qResults = query(collection(db, 'results'), orderBy('createdAt', 'desc'));
      const snapResults = await getDocs(qResults);
      const fetchedResults: AdminResult[] = [];
      snapResults.forEach((doc) => {
        const data = doc.data();
        fetchedResults.push({
          id: doc.id,
          name: data.name,
          score: data.score,
          totalQuestions: data.totalQuestions,
          createdAt: data.createdAt
        });
      });
      setResults(fetchedResults);

      // Fetch Content (admin/teacher/monitor)
      const qContent = query(collection(db, 'content'), orderBy('createdAt', 'desc'));
      const snapContent = await getDocs(qContent);
      const fetchedContent: ContentItem[] = [];
      snapContent.forEach((doc) => {
        const data = doc.data();
        fetchedContent.push({
          id: doc.id,
          type: data.type,
          title: data.title,
          description: data.description || '',
          url: data.url,
          createdAt: data.createdAt
        });
      });
      setContents(fetchedContent);
      
      // Fetch Questions (admin/teacher/monitor)
      const qQuestions = query(collection(db, 'questions'), orderBy('createdAt', 'desc'));
      const snapQuestions = await getDocs(qQuestions);
      const fetchedQuestions: QuestionData[] = [];
      snapQuestions.forEach((doc) => {
        const data = doc.data();
        fetchedQuestions.push({
          id: doc.id,
          text: data.text,
          options: data.options,
          correctAnswerIndex: data.correctAnswerIndex,
          createdAt: data.createdAt
        });
      });
      setQuestionsList(fetchedQuestions);

      if (userRoleData.role === 'admin') {
        // Fetch Certificates
        const qCerts = query(collection(db, 'certificates'), orderBy('createdAt', 'desc'));
        const snapCerts = await getDocs(qCerts);
        const fetchedCerts: Certificate[] = [];
        snapCerts.forEach((doc) => {
          const data = doc.data();
          fetchedCerts.push({
            id: doc.id,
            userId: data.userId,
            title: data.title,
            url: data.url,
            createdAt: data.createdAt
          });
        });
        setCertificates(fetchedCerts);
      }

      if (userRoleData.role === 'admin' || userRoleData.role === 'teacher') {
        // Fetch Users
        const snapUsers = await getDocs(collection(db, 'users'));
        const fetchedUsers: UserData[] = [];
        snapUsers.forEach((doc) => {
          const data = doc.data();
          fetchedUsers.push({
            id: doc.id,
            name: data.name || 'Unknown',
            contact: data.contact || 'No Contact',
            role: data.role || 'user',
            isBanned: data.isBanned || false,
            class: data.class || 'none',
            createdAt: data.createdAt || new Date().toISOString()
          });
        });
        setUsersList(fetchedUsers);
  
        // Fetch Complaints
        const qComplaints = query(collection(db, 'complaints'), orderBy('createdAt', 'desc'));
        const snapComplaints = await getDocs(qComplaints);
        const fetchedComplaints: ComplaintData[] = [];
        snapComplaints.forEach((doc) => {
          const data = doc.data();
          fetchedComplaints.push({
            id: doc.id,
            userId: data.userId,
            userName: data.userName,
            title: data.title,
            description: data.description,
            status: data.status,
            createdAt: data.createdAt
          });
        });
        setComplaintsList(fetchedComplaints);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'admin_data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleUpdateRole = async (userId: string, newRole: string) => {
    try {
      const { setDoc, doc } = await import('firebase/firestore');
      await setDoc(doc(db, 'users', userId), { role: newRole }, { merge: true });
      setUsersList(prev => prev.map(u => u.id === userId ? { ...u, role: newRole } : u));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${userId}`);
    }
  };

  const handleToggleBan = async (userId: string, currentStatus: boolean) => {
    try {
      const { setDoc, doc } = await import('firebase/firestore');
      await setDoc(doc(db, 'users', userId), { isBanned: !currentStatus }, { merge: true });
      setUsersList(prev => prev.map(u => u.id === userId ? { ...u, isBanned: !currentStatus } : u));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${userId}`);
    }
  };

  const handleResolveComplaint = async (complaintId: string) => {
    try {
      const { setDoc, doc } = await import('firebase/firestore');
      await setDoc(doc(db, 'complaints', complaintId), { status: 'resolved' }, { merge: true });
      setComplaintsList(prev => prev.map(c => c.id === complaintId ? { ...c, status: 'resolved' } : c));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `complaints/${complaintId}`);
    }
  };

  const handleDeleteResult = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteDoc(doc(db, 'results', id));
      setResults(prev => prev.filter(r => r.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `results/${id}`);
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteContent = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteDoc(doc(db, 'content', id));
      setContents(prev => prev.filter(c => c.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `content/${id}`);
    } finally {
      setDeletingId(null);
    }
  };

  const handleAddContent = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    
    let finalUrl = '';
    const isFileUpload = newItemType === 'ad' || newItemType === 'paper';
    
    if (isFileUpload) {
      if (!newItemTitle) return;
      if (!newItemFile && !newItemUrl) {
        setUploadError('कृपया इमेज अपलोड करा किंवा इमेजची लिंक द्या.');
        return;
      }
      
      setIsAdding(true);
      
      if (newItemFile) {
        try {
          // Compress and convert to Base64
          if (newItemFile.type.startsWith('image/')) {
             finalUrl = await compressImageToBase64(newItemFile);
          } else {
             setUploadError('फक्त इमेज (JPG/PNG) अपलोड करा.');
             setIsAdding(false);
             return;
          }
        } catch (error) {
          console.error("Upload error:", error);
          setUploadError('इमेज प्रोसेस करण्यात अडचण आली. कृपया इमेजची लिंक (URL) वापरून पहा.');
          setIsAdding(false);
          return;
        }
      } else {
        finalUrl = newItemUrl;
      }
    } else {
      if (!newItemTitle || !newItemUrl) return;
      setIsAdding(true);
      finalUrl = newItemUrl;
    }
    
    try {
      const newDoc = {
        type: newItemType,
        title: newItemTitle,
        description: newItemDesc,
        url: finalUrl,
        createdAt: new Date().toISOString()
      };
      const docRef = await addDoc(collection(db, 'content'), newDoc);
      setContents([{ id: docRef.id, ...newDoc } as ContentItem, ...contents]);
      
      // Reset form
      setNewItemTitle('');
      setNewItemDesc('');
      setNewItemUrl('');
      setNewItemFile(null);
      setUploadError(null);
      // Reset file input
      const fileInput = document.getElementById('contentFileInput') as HTMLInputElement;
      if (fileInput) fileInput.value = '';
    } catch (error) {
      setUploadError('माहिती सेव्ह करताना अडचण आली.');
      handleFirestoreError(error, OperationType.CREATE, 'content');
    } finally {
      setIsAdding(false);
    }
  };

  const handleAddCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCertTitle || !newCertFile || !newCertUserId) return;
    
    setIsAddingCert(true);
    try {
      let downloadUrl = '';
      if (newCertFile.type.startsWith('image/')) {
         downloadUrl = await compressImageToBase64(newCertFile);
      } else {
         alert('फक्त इमेज (JPG/PNG) अपलोड करा.');
         setIsAddingCert(false);
         return;
      }

      const newDoc = {
        userId: newCertUserId,
        title: newCertTitle,
        url: downloadUrl,
        createdAt: new Date().toISOString()
      };
      const docRef = await addDoc(collection(db, 'certificates'), newDoc);
      setCertificates([{ id: docRef.id, ...newDoc } as Certificate, ...certificates]);
      
      // Reset form
      setNewCertUserId('');
      setNewCertTitle('');
      setNewCertFile(null);
      // Reset file input
      const fileInput = document.getElementById('certFileInput') as HTMLInputElement;
      if (fileInput) fileInput.value = '';
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'certificates');
    } finally {
      setIsAddingCert(false);
    }
  };

  const handleDeleteCertificate = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteDoc(doc(db, 'certificates', id));
      setCertificates(prev => prev.filter(c => c.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `certificates/${id}`);
    } finally {
      setDeletingId(null);
    }
  };

  const handleAddToDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQText || !newQOpt1 || !newQOpt2 || !newQOpt3 || !newQOpt4) return;
    
    setDraftQuestions([
      ...draftQuestions,
      {
        text: newQText,
        options: [newQOpt1, newQOpt2, newQOpt3, newQOpt4],
        correctAnswerIndex: newQCorrect
      }
    ]);
    
    // Reset individual form fields
    setNewQText('');
    setNewQOpt1('');
    setNewQOpt2('');
    setNewQOpt3('');
    setNewQOpt4('');
    setNewQCorrect(0);
  };

  const handleSaveGroup = async () => {
    if (draftQuestions.length < 10) {
      alert('कृपया एका ग्रुप मध्ये किमान 10 प्रश्न जोडा.');
      return;
    }
    
    setIsAddingQ(true);
    try {
      const { writeBatch } = await import('firebase/firestore');
      const batch = writeBatch(db);
      const newSavedQuestions = [];
      
      for (const q of draftQuestions) {
        const docRef = doc(collection(db, 'questions'));
        const newDoc = {
          ...q,
          createdAt: new Date().toISOString()
        };
        batch.set(docRef, newDoc);
        newSavedQuestions.push({ id: docRef.id, ...newDoc });
      }
      
      await batch.commit();
      
      // Update local state
      setQuestionsList([...newSavedQuestions, ...questionsList]);
      
      // Clear drafts
      setDraftQuestions([]);
      alert(`यशस्वीरीत्या ${draftQuestions.length} प्रश्नांचा ग्रुप सेव्ह केला!`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'questions');
    } finally {
      setIsAddingQ(false);
    }
  };

  const handleRemoveFromDraft = (index: number) => {
    setDraftQuestions(draftQuestions.filter((_, i) => i !== index));
  };

  const handleDeleteQuestion = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteDoc(doc(db, 'questions', id));
      setQuestionsList(prev => prev.filter(q => q.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `questions/${id}`);
    } finally {
      setDeletingId(null);
    }
  };

  const handleAssignRoleByEmail = async (email: string, targetRole: 'teacher' | 'monitor') => {
    if (!email) return;
    
    // Find user in the list by email
    const userToUpdate = usersList.find(u => 
      (u.contact && u.contact.toLowerCase() === email.toLowerCase()) || 
      (u.email && u.email.toLowerCase() === email.toLowerCase())
    );

    if (!userToUpdate) {
      alert(`ह्या ई-मेल ने नोंदणी केलेला युजर सापडला नाही: ${email}\nकृपया युजरने ॲपमध्ये एकदा लॉग इन केल्याची खात्री करा.`);
      return;
    }

    try {
      await handleUpdateRole(userToUpdate.id, targetRole);
      targetRole === 'teacher' ? setTeacherEmail('') : setMonitorEmail('');
      alert(`यशस्वीरीत्या ${userToUpdate.name} ला ${targetRole} बनवले!`);
    } catch (error) {
       console.error("Error updating role directly:", error);
    }
  };

  const handleDeleteUser = async (id: string, name: string) => {
    setDeletingId(id);
    try {
      await deleteDoc(doc(db, 'users', id));
      setUsersList(prev => prev.filter(u => u.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${id}`);
    } finally {
      setDeletingId(null);
    }
  };

  // Filter users based on search
  const filteredUsers = usersList.filter(u => {
    const term = userSearchTerm.toLowerCase();
    const nameMatch = u.name?.toLowerCase().includes(term);
    const contactMatch = u.contact?.toLowerCase().includes(term);
    const emailMatch = u.email?.toLowerCase().includes(term);
    return nameMatch || contactMatch || emailMatch;
  });

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="min-h-screen bg-slate-900 p-4 md:p-8 text-white"
    >
      <div className="max-w-5xl mx-auto">
        <button
          onClick={onBack}
          className="flex items-center text-rose-400 hover:text-rose-300 mb-8 transition-colors"
        >
          <ArrowLeft className="w-5 h-5 mr-2" />
          मागे जा
        </button>

        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center">
            <div className="w-16 h-16 bg-rose-500/20 rounded-full flex items-center justify-center mr-4 border border-rose-500/30">
              <Shield className="w-8 h-8 text-rose-400" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-white">
                {userRoleData.role === 'teacher' ? 'शिक्षक डॅशबोर्ड' : 'ॲडमिन डॅशबोर्ड'}
              </h1>
              <p className="text-slate-400 mt-1">सर्व व्यवस्थापन येथे करा</p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 mb-8 border-b border-slate-700 pb-2">
          <button
            onClick={() => setActiveTab('results')}
            className={`pb-2 px-4 font-medium transition-colors ${activeTab === 'results' ? 'text-rose-400 border-b-2 border-rose-400' : 'text-slate-400 hover:text-slate-200'}`}
          >
            युजर निकाल (User Results)
          </button>
          
          {(userRoleData.role === 'admin' || userRoleData.role === 'teacher') && (
            <button
              onClick={() => setActiveTab('users')}
              className={`pb-2 px-4 font-medium transition-colors ${activeTab === 'users' ? 'text-rose-400 border-b-2 border-rose-400' : 'text-slate-400 hover:text-slate-200'}`}
            >
              युजर्स (Users)
            </button>
          )}
          
          <button
            onClick={() => setActiveTab('questions')}
            className={`pb-2 px-4 font-medium transition-colors ${activeTab === 'questions' ? 'text-rose-400 border-b-2 border-rose-400' : 'text-slate-400 hover:text-slate-200'}`}
          >
            प्रश्न (Questions)
          </button>
          
          <button
            onClick={() => setActiveTab('content')}
            className={`pb-2 px-4 font-medium transition-colors ${activeTab === 'content' ? 'text-rose-400 border-b-2 border-rose-400' : 'text-slate-400 hover:text-slate-200'}`}
          >
            कंटेंट (Ads, Notes, Papers)
          </button>
          
          {userRoleData.role === 'admin' && (
            <button
              onClick={() => setActiveTab('certificates')}
              className={`pb-2 px-4 font-medium transition-colors ${activeTab === 'certificates' ? 'text-rose-400 border-b-2 border-rose-400' : 'text-slate-400 hover:text-slate-200'}`}
            >
              सर्टिफिकेट्स (Certificates)
            </button>
          )}

          {(userRoleData.role === 'admin' || userRoleData.role === 'teacher') && (
            <button
              onClick={() => setActiveTab('complaints')}
              className={`pb-2 px-4 font-medium transition-colors ${activeTab === 'complaints' ? 'text-rose-400 border-b-2 border-rose-400' : 'text-slate-400 hover:text-slate-200'}`}
            >
              तक्रारी (Complaints)
            </button>
          )}
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-rose-500" />
          </div>
        ) : activeTab === 'results' ? (
          <div className="bg-slate-800 rounded-3xl overflow-hidden border border-slate-700 shadow-2xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-700/50 text-slate-300 text-sm uppercase tracking-wider border-b border-slate-600">
                    <th className="p-4 font-medium">नाव</th>
                    <th className="p-4 font-medium">स्कोर</th>
                    <th className="p-4 font-medium">एकूण प्रश्न</th>
                    <th className="p-4 font-medium">तारीख</th>
                    <th className="p-4 font-medium text-right">कृती</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/50">
                  {results.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-slate-400">
                        अद्याप कोणतेही निकाल नाहीत.
                      </td>
                    </tr>
                  ) : (
                    results.map((result) => (
                      <tr key={result.id} className="hover:bg-slate-700/30 transition-colors">
                        <td className="p-4 font-medium text-slate-200">{result.name}</td>
                        <td className="p-4 font-mono text-indigo-400 font-bold">{result.score}</td>
                        <td className="p-4 text-slate-400">{result.totalQuestions}</td>
                        <td className="p-4 text-slate-400 text-sm">
                          {new Date(result.createdAt).toLocaleString('mr-IN')}
                        </td>
                        <td className="p-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteResult(result.id)}
                            disabled={deletingId === result.id}
                            className="p-2 text-slate-400 hover:text-rose-400 hover:bg-rose-400/10 rounded-lg transition-colors disabled:opacity-50"
                            title="निकाल डिलीट करा"
                          >
                            {deletingId === result.id ? (
                              <Loader2 className="w-5 h-5 animate-spin" />
                            ) : (
                              <Trash2 className="w-5 h-5" />
                            )}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : activeTab === 'users' ? (
          <div className="space-y-6">
            {/* Search and Role Assignment Forms */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-slate-800 p-4 rounded-2xl border border-slate-700">
                <label className="block text-sm font-medium text-slate-400 mb-2">युजर शोधा (Search Users)</label>
                <input 
                  type="text" 
                  value={userSearchTerm}
                  onChange={(e) => setUserSearchTerm(e.target.value)}
                  placeholder="ई-मेल किंवा नाव..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2 text-white outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              {userRoleData.role === 'admin' && (
                <div className="bg-slate-800 p-4 rounded-2xl border border-slate-700">
                  <label className="block text-sm font-medium text-slate-400 mb-2">शिक्षक जोडा (Add Teacher)</label>
                  <div className="flex gap-2">
                    <input 
                      type="email" 
                      value={teacherEmail}
                      onChange={(e) => setTeacherEmail(e.target.value)}
                      placeholder="शिक्षक ई-मेल (Teacher Email)"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2 text-white outline-none focus:ring-1 focus:ring-purple-500 text-sm"
                    />
                    <button 
                      type="button"
                      onClick={() => handleAssignRoleByEmail(teacherEmail, 'teacher')}
                      className="bg-purple-600 hover:bg-purple-700 text-white px-3 py-2 rounded-xl text-sm font-medium whitespace-nowrap"
                    >
                      जोडा
                    </button>
                  </div>
                </div>
              )}

              {(userRoleData.role === 'admin' || userRoleData.role === 'teacher') && (
                <div className="bg-slate-800 p-4 rounded-2xl border border-slate-700">
                  <label className="block text-sm font-medium text-slate-400 mb-2">मॉनिटर जोडा (Add Monitor)</label>
                  <div className="flex gap-2">
                    <input 
                      type="email" 
                      value={monitorEmail}
                      onChange={(e) => setMonitorEmail(e.target.value)}
                      placeholder="मॉनिटर ई-मेल (Monitor Email)"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2 text-white outline-none focus:ring-1 focus:ring-amber-500 text-sm"
                    />
                    <button 
                      type="button"
                      onClick={() => handleAssignRoleByEmail(monitorEmail, 'monitor')}
                      className="bg-amber-600 hover:bg-amber-700 text-white px-3 py-2 rounded-xl text-sm font-medium whitespace-nowrap"
                    >
                      जोडा
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="bg-slate-800 rounded-3xl overflow-hidden border border-slate-700 shadow-2xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-700/50 text-slate-300 text-sm uppercase tracking-wider border-b border-slate-600">
                      <th className="p-4 font-medium">नाव (Name)</th>
                      <th className="p-4 font-medium">ई-मेल / संपर्क (Email)</th>
                      <th className="p-4 font-medium">वर्ग (Class)</th>
                      <th className="p-4 font-medium">रोल (Role)</th>
                      <th className="p-4 font-medium text-right">कृती (Action)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/50">
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-slate-400">
                          कोणताही युजर सापडला नाही.
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((u) => {
                         const canEditRole = userRoleData.role === 'admin' && u.role !== 'admin' || (userRoleData.role === 'teacher' && ['user', 'monitor'].includes(u.role));
                         const isBanned = u.isBanned;
                         const emailDisplay = u.email || u.contact || '-';
                         
                         return (
                        <tr key={u.id} className={`hover:bg-slate-700/30 transition-colors ${isBanned ? 'opacity-50' : ''}`}>
                          <td className="p-4">
                            <div className="flex items-center gap-3">
                              {u.profilePhotoUrl ? (
                                <img src={u.profilePhotoUrl} alt="" className="w-8 h-8 rounded-full object-cover" />
                              ) : (
                                <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center">
                                  <Users className="w-4 h-4 text-slate-400" />
                                </div>
                              )}
                              <div>
                                <p className="font-medium text-slate-200">{u.name} {isBanned && <span className="text-red-400 text-xs ml-1">(Banned)</span>}</p>
                              </div>
                            </div>
                          </td>
                          <td className="p-4 text-slate-400 text-sm">{emailDisplay}</td>
                          <td className="p-4 text-slate-400 text-sm">{u.class || '-'}</td>
                          <td className="p-4">
                            {canEditRole ? (
                              <select 
                                value={u.role} 
                                onChange={(e) => handleUpdateRole(u.id, e.target.value)}
                                className="bg-slate-900 border border-slate-700 rounded p-1 text-sm text-white outline-none focus:ring-1 focus:ring-indigo-500"
                              >
                                <option value="user">User</option>
                                <option value="monitor">Monitor</option>
                                {userRoleData.role === 'admin' && <option value="teacher">Teacher</option>}
                              </select>
                            ) : (
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize 
                                ${u.role === 'admin' ? 'bg-rose-100 text-rose-800' : 
                                  u.role === 'teacher' ? 'bg-purple-100 text-purple-800' : 
                                  u.role === 'monitor' ? 'bg-amber-100 text-amber-800' : 
                                  'bg-indigo-100 text-indigo-800'}`}>
                                {u.role}
                              </span>
                            )}
                          </td>
                          <td className="p-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {canEditRole && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleBan(u.id, !!u.isBanned)}
                                  className={`px-3 py-1.5 rounded-md text-xs font-medium ${u.isBanned ? 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30' : 'bg-red-500/20 text-red-400 hover:bg-red-500/30'}`}
                                >
                                  {u.isBanned ? 'Unban' : 'Ban'}
                                </button>
                              )}
                              {userRoleData.role === 'admin' && u.role !== 'admin' && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteUser(u.id, u.name)}
                                  disabled={deletingId === u.id}
                                  className="p-1 text-slate-400 hover:text-rose-400 hover:bg-rose-400/10 rounded transition-colors disabled:opacity-50"
                                  title="युजर डिलीट करा"
                                >
                                  {deletingId === u.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )})
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : activeTab === 'complaints' ? (
          <div className="bg-slate-800 rounded-3xl overflow-hidden border border-slate-700 shadow-2xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-700/50 text-slate-300 text-sm uppercase tracking-wider border-b border-slate-600">
                    <th className="p-4 font-medium">तक्रारदार (By)</th>
                    <th className="p-4 font-medium">विषय (Title)</th>
                    <th className="p-4 font-medium">तपशील (Description)</th>
                    <th className="p-4 font-medium">तारीख</th>
                    <th className="p-4 font-medium">स्थिती (Status)</th>
                    <th className="p-4 font-medium">कृती (Action)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/50">
                  {complaintsList.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400">
                        अद्याप कोणत्याही तक्रारी नाहीत.
                      </td>
                    </tr>
                  ) : (
                    complaintsList.map((c) => (
                      <tr key={c.id} className={`hover:bg-slate-700/30 transition-colors ${c.status === 'resolved' ? 'opacity-60' : ''}`}>
                        <td className="p-4 font-medium text-slate-200">{c.userName}</td>
                        <td className="p-4 font-medium text-indigo-300">{c.title}</td>
                        <td className="p-4 text-slate-400 text-sm max-w-xs truncate">{c.description}</td>
                        <td className="p-4 text-slate-400 text-sm">
                          {new Date(c.createdAt).toLocaleString('mr-IN')}
                        </td>
                        <td className="p-4">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${c.status === 'resolved' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                            {c.status}
                          </span>
                        </td>
                        <td className="p-4 text-sm">
                          {c.status === 'pending' && (
                            <button
                              onClick={() => handleResolveComplaint(c.id)}
                              className="px-3 py-1 rounded-md text-xs font-medium bg-indigo-500/20 text-indigo-400 hover:bg-indigo-500/30"
                            >
                              Mark Resolved
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : activeTab === 'content' ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Add Content Form */}
            <div className="lg:col-span-1 bg-slate-800 rounded-3xl p-6 border border-slate-700 shadow-2xl h-fit">
              <h2 className="text-xl font-bold mb-6 flex items-center">
                <Plus className="w-5 h-5 mr-2 text-rose-400" />
                नवीन ॲड करा
              </h2>
              <form onSubmit={handleAddContent} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-1">प्रकार (Type)</label>
                  <select 
                    value={newItemType}
                    onChange={(e) => setNewItemType(e.target.value as any)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-white focus:ring-2 focus:ring-rose-500 outline-none"
                  >
                    <option value="ad">Ad / Banner</option>
                    <option value="pdf">PDF</option>
                    <option value="note">Note</option>
                    <option value="paper">Paper (Image Link)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-1">शीर्षक (Title)</label>
                  <input 
                    type="text" 
                    required
                    value={newItemTitle}
                    onChange={(e) => setNewItemTitle(e.target.value)}
                    placeholder="उदा. तलाठी भरती पेपर"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-white focus:ring-2 focus:ring-rose-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-1">माहिती (Description - Optional)</label>
                  <textarea 
                    value={newItemDesc}
                    onChange={(e) => setNewItemDesc(e.target.value)}
                    placeholder="थोडक्यात माहिती..."
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-white focus:ring-2 focus:ring-rose-500 outline-none h-24 resize-none"
                  />
                </div>
                {(newItemType === 'pdf' || newItemType === 'note') ? (
                  <div>
                    <label className="block text-sm font-medium text-slate-400 mb-1">लिंक (URL / Google Drive Link)</label>
                    <input 
                      type="url" 
                      required
                      value={newItemUrl}
                      onChange={(e) => setNewItemUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-white focus:ring-2 focus:ring-rose-500 outline-none"
                    />
                    <p className="text-xs text-slate-500 mt-2">
                      * PDF/Notes साठी Google Drive लिंक किंवा इतर URL वापरा.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-400 mb-1">इमेज अपलोड करा (JPG/PNG)</label>
                      <input 
                        type="file" 
                        id="contentFileInput"
                        accept="image/jpeg, image/png, image/webp"
                        onChange={(e) => setNewItemFile(e.target.files ? e.target.files[0] : null)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-white focus:ring-2 focus:ring-rose-500 outline-none file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-rose-50 file:text-rose-700 hover:file:bg-rose-100"
                      />
                    </div>
                    <div className="flex items-center">
                      <div className="flex-grow border-t border-slate-700"></div>
                      <span className="px-3 text-slate-500 text-sm">किंवा</span>
                      <div className="flex-grow border-t border-slate-700"></div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-400 mb-1">इमेजची लिंक द्या (URL)</label>
                      <input 
                        type="url" 
                        value={newItemUrl}
                        onChange={(e) => setNewItemUrl(e.target.value)}
                        placeholder="https://... (इमेज अपलोड होत नसल्यास लिंक वापरा)"
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-white focus:ring-2 focus:ring-rose-500 outline-none"
                      />
                    </div>
                    <p className="text-xs text-slate-500 mt-2">
                      * Ad/Banner आणि Paper साठी स्पष्ट दिसणारी इमेज अपलोड करा किंवा इमेजची लिंक द्या.
                    </p>
                  </div>
                )}
                
                {uploadError && (
                  <div className="bg-red-500/10 border border-red-500/50 text-red-400 p-3 rounded-xl text-sm">
                    {uploadError}
                  </div>
                )}

                <button 
                  type="submit"
                  disabled={isAdding}
                  className="w-full bg-rose-600 hover:bg-rose-700 text-white font-medium py-3 rounded-xl transition-colors flex justify-center items-center disabled:opacity-50"
                >
                  {isAdding ? <Loader2 className="w-5 h-5 animate-spin" /> : 'सेव्ह करा'}
                </button>
              </form>
            </div>

            {/* Content List */}
            <div className="lg:col-span-2 bg-slate-800 rounded-3xl overflow-hidden border border-slate-700 shadow-2xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-700/50 text-slate-300 text-sm uppercase tracking-wider border-b border-slate-600">
                      <th className="p-4 font-medium">प्रकार</th>
                      <th className="p-4 font-medium">शीर्षक</th>
                      <th className="p-4 font-medium text-right">कृती</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/50">
                    {contents.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="p-8 text-center text-slate-400">
                          अद्याप कोणताही कंटेंट नाही.
                        </td>
                      </tr>
                    ) : (
                      contents.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-700/30 transition-colors">
                          <td className="p-4">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize
                              ${item.type === 'ad' ? 'bg-purple-100 text-purple-800' : 
                                item.type === 'pdf' ? 'bg-rose-100 text-rose-800' : 
                                item.type === 'note' ? 'bg-emerald-100 text-emerald-800' : 
                                'bg-amber-100 text-amber-800'}`}
                            >
                              {item.type}
                            </span>
                          </td>
                          <td className="p-4">
                            <p className="font-medium text-slate-200">{item.title}</p>
                            <a href={item.url} target="_blank" rel="noopener noreferrer" className="text-xs text-indigo-400 hover:underline truncate max-w-xs block">
                              {item.url}
                            </a>
                          </td>
                          <td className="p-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteContent(item.id)}
                              disabled={deletingId === item.id}
                              className="p-2 text-slate-400 hover:text-rose-400 hover:bg-rose-400/10 rounded-lg transition-colors disabled:opacity-50"
                            >
                              {deletingId === item.id ? (
                                <Loader2 className="w-5 h-5 animate-spin" />
                              ) : (
                                <Trash2 className="w-5 h-5" />
                              )}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : activeTab === 'certificates' ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Add Certificate Form */}
            <div className="lg:col-span-1 bg-slate-800 rounded-3xl p-6 border border-slate-700 shadow-2xl h-fit">
              <h2 className="text-xl font-bold mb-6 flex items-center">
                <Award className="w-5 h-5 mr-2 text-rose-400" />
                सर्टिफिकेट ॲड करा
              </h2>
              <form onSubmit={handleAddCertificate} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-1">युजर आयडी (User ID)</label>
                  <input 
                    type="text" 
                    required
                    value={newCertUserId}
                    onChange={(e) => setNewCertUserId(e.target.value)}
                    placeholder="युजरचा आयडी टाका"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-white focus:ring-2 focus:ring-rose-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-1">शीर्षक (Title)</label>
                  <input 
                    type="text" 
                    required
                    value={newCertTitle}
                    onChange={(e) => setNewCertTitle(e.target.value)}
                    placeholder="उदा. प्रथम क्रमांक"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-white focus:ring-2 focus:ring-rose-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-1">सर्टिफिकेट फाईल (Image/PDF)</label>
                  <input 
                    type="file" 
                    id="certFileInput"
                    required
                    accept="image/*,application/pdf"
                    onChange={(e) => setNewCertFile(e.target.files ? e.target.files[0] : null)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-white focus:ring-2 focus:ring-rose-500 outline-none file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-rose-50 file:text-rose-700 hover:file:bg-rose-100"
                  />
                </div>
                <button 
                  type="submit"
                  disabled={isAddingCert}
                  className="w-full bg-rose-600 hover:bg-rose-700 text-white font-medium py-3 rounded-xl transition-colors flex justify-center items-center disabled:opacity-50"
                >
                  {isAddingCert ? <Loader2 className="w-5 h-5 animate-spin" /> : 'सेव्ह करा'}
                </button>
              </form>
            </div>

            {/* Certificates List */}
            <div className="lg:col-span-2 bg-slate-800 rounded-3xl overflow-hidden border border-slate-700 shadow-2xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-700/50 text-slate-300 text-sm uppercase tracking-wider border-b border-slate-600">
                      <th className="p-4 font-medium">युजर आयडी</th>
                      <th className="p-4 font-medium">शीर्षक</th>
                      <th className="p-4 font-medium text-right">कृती</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/50">
                    {certificates.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="p-8 text-center text-slate-400">
                          अद्याप कोणतेही सर्टिफिकेट नाही.
                        </td>
                      </tr>
                    ) : (
                      certificates.map((cert) => (
                        <tr key={cert.id} className="hover:bg-slate-700/30 transition-colors">
                          <td className="p-4 font-mono text-xs text-slate-400">{cert.userId}</td>
                          <td className="p-4">
                            <p className="font-medium text-slate-200">{cert.title}</p>
                            <a href={cert.url} target="_blank" rel="noopener noreferrer" className="text-xs text-indigo-400 hover:underline truncate max-w-xs block">
                              {cert.url}
                            </a>
                          </td>
                          <td className="p-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteCertificate(cert.id)}
                              disabled={deletingId === cert.id}
                              className="p-2 text-slate-400 hover:text-rose-400 hover:bg-rose-400/10 rounded-lg transition-colors disabled:opacity-50"
                            >
                              {deletingId === cert.id ? (
                                <Loader2 className="w-5 h-5 animate-spin" />
                              ) : (
                                <Trash2 className="w-5 h-5" />
                              )}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : activeTab === 'questions' ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Add Question Form */}
            <div className="lg:col-span-1 bg-slate-800 rounded-3xl p-6 border border-slate-700 shadow-2xl h-fit">
              <h2 className="text-xl font-bold mb-6 flex items-center">
                <HelpCircle className="w-5 h-5 mr-2 text-rose-400" />
                नवीन प्रश्नांचा ग्रुप तयार करा
              </h2>
              <form onSubmit={handleAddToDraft} className="space-y-4 border-b border-slate-700 pb-6 mb-6">
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-1">प्रश्न</label>
                  <textarea 
                    required
                    value={newQText}
                    onChange={(e) => setNewQText(e.target.value)}
                    placeholder="प्रश्न टाईप करा..."
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-white focus:ring-2 focus:ring-rose-500 outline-none h-24 resize-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-1">पर्याय 1 {newQCorrect === 0 && <span className="text-emerald-400 text-xs ml-2">(बरोबर)</span>}</label>
                  <div className="flex items-center">
                    <input type="radio" name="correct" checked={newQCorrect === 0} onChange={() => setNewQCorrect(0)} className="mr-2" />
                    <input type="text" required value={newQOpt1} onChange={(e) => setNewQOpt1(e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2 text-white focus:ring-2 focus:ring-rose-500 outline-none" />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-1">पर्याय 2 {newQCorrect === 1 && <span className="text-emerald-400 text-xs ml-2">(बरोबर)</span>}</label>
                  <div className="flex items-center">
                    <input type="radio" name="correct" checked={newQCorrect === 1} onChange={() => setNewQCorrect(1)} className="mr-2" />
                    <input type="text" required value={newQOpt2} onChange={(e) => setNewQOpt2(e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2 text-white focus:ring-2 focus:ring-rose-500 outline-none" />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-1">पर्याय 3 {newQCorrect === 2 && <span className="text-emerald-400 text-xs ml-2">(बरोबर)</span>}</label>
                  <div className="flex items-center">
                    <input type="radio" name="correct" checked={newQCorrect === 2} onChange={() => setNewQCorrect(2)} className="mr-2" />
                    <input type="text" required value={newQOpt3} onChange={(e) => setNewQOpt3(e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2 text-white focus:ring-2 focus:ring-rose-500 outline-none" />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-1">पर्याय 4 {newQCorrect === 3 && <span className="text-emerald-400 text-xs ml-2">(बरोबर)</span>}</label>
                  <div className="flex items-center">
                    <input type="radio" name="correct" checked={newQCorrect === 3} onChange={() => setNewQCorrect(3)} className="mr-2" />
                    <input type="text" required value={newQOpt4} onChange={(e) => setNewQOpt4(e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2 text-white focus:ring-2 focus:ring-rose-500 outline-none" />
                  </div>
                </div>
                <button 
                  type="submit"
                  className="w-full bg-slate-700 hover:bg-slate-600 text-white font-medium py-3 rounded-xl transition-colors flex justify-center items-center"
                >
                  ग्रुपमध्ये जोडा
                </button>
              </form>

              <div className="space-y-4">
                <div className="flex justify-between items-center text-sm font-medium text-slate-300">
                  <span>ड्राफ्ट प्रश्नांची संख्या:</span>
                  <span className={draftQuestions.length >= 10 ? 'text-emerald-400' : 'text-rose-400'}>
                    {draftQuestions.length} / 10+
                  </span>
                </div>
                
                {draftQuestions.length > 0 && (
                  <div className="max-h-60 overflow-y-auto space-y-2 pr-2">
                    {draftQuestions.map((q, i) => (
                      <div key={i} className="bg-slate-900 p-3 rounded-lg flex justify-between items-start group">
                        <div>
                          <p className="text-sm text-slate-200 line-clamp-1">{i + 1}. {q.text}</p>
                          <p className="text-xs text-emerald-400 mt-1">✓ {q.options[q.correctAnswerIndex]}</p>
                        </div>
                        <button 
                          type="button"
                          onClick={() => handleRemoveFromDraft(i)}
                          className="text-slate-500 hover:text-rose-400 p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <button 
                  onClick={handleSaveGroup}
                  disabled={draftQuestions.length < 10 || isAddingQ}
                  className="w-full bg-rose-600 hover:bg-rose-700 disabled:bg-slate-700 disabled:text-slate-500 text-white font-medium py-3 rounded-xl transition-colors flex justify-center items-center"
                >
                  {isAddingQ ? <Loader2 className="w-5 h-5 animate-spin" /> : 'संपूर्ण ग्रुप सेव्ह करा'}
                </button>
                {draftQuestions.length > 0 && draftQuestions.length < 10 && (
                   <p className="text-xs text-rose-400 text-center">सेव्ह करण्यासाठी अजून {10 - draftQuestions.length} प्रश्न आवश्यक आहेत.</p>
                )}
              </div>
            </div>

            {/* Questions List */}
            <div className="lg:col-span-2 bg-slate-800 rounded-3xl overflow-hidden border border-slate-700 shadow-2xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-700/50 text-slate-300 text-sm uppercase tracking-wider border-b border-slate-600">
                      <th className="p-4 font-medium">प्रश्न</th>
                      <th className="p-4 font-medium">पर्याय</th>
                      <th className="p-4 font-medium text-right">कृती</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/50">
                    {questionsList.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="p-8 text-center text-slate-400">
                          अद्याप कोणतेही प्रश्न नाहीत.
                        </td>
                      </tr>
                    ) : (
                      questionsList.map((q) => (
                        <tr key={q.id} className="hover:bg-slate-700/30 transition-colors">
                          <td className="p-4">
                            <p className="font-medium text-slate-200 line-clamp-2">{q.text}</p>
                          </td>
                          <td className="p-4">
                            <ul className="text-xs text-slate-400 space-y-1">
                              {q.options.map((opt, idx) => (
                                <li key={idx} className={idx === q.correctAnswerIndex ? 'text-emerald-400 font-medium' : ''}>
                                  {idx + 1}. {opt}
                                </li>
                              ))}
                            </ul>
                          </td>
                          <td className="p-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteQuestion(q.id)}
                              disabled={deletingId === q.id}
                              className="p-2 text-slate-400 hover:text-rose-400 hover:bg-rose-400/10 rounded-lg transition-colors disabled:opacity-50"
                            >
                              {deletingId === q.id ? (
                                <Loader2 className="w-5 h-5 animate-spin" />
                              ) : (
                                <Trash2 className="w-5 h-5" />
                              )}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </motion.div>
  );
};
