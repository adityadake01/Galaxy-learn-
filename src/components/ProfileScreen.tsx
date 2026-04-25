import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, LogOut, Award, FileText, Loader2, Download, MessageSquare, Camera } from 'lucide-react';
import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';
import { db, auth, logout, handleFirestoreError, OperationType, saveUser, submitComplaint, updateUserPhoto } from '../firebase';

interface ProfileScreenProps {
  onBack: () => void;
  onLogout: () => void;
}

interface UserResult {
  id: string;
  score: number;
  totalQuestions: number;
  createdAt: string;
}

interface Certificate {
  id: string;
  title: string;
  url: string;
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

export const ProfileScreen: React.FC<ProfileScreenProps> = ({ onBack, onLogout }) => {
  const [results, setResults] = useState<UserResult[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [userClass, setUserClass] = useState<string>('none');
  const [profilePhotoUrl, setProfilePhotoUrl] = useState<string | null>(null);
  
  // Complaint state
  const [complaintTitle, setComplaintTitle] = useState('');
  const [complaintDesc, setComplaintDesc] = useState('');
  const [isSubmittingComplaint, setIsSubmittingComplaint] = useState(false);
  const [complaintSuccess, setComplaintSuccess] = useState(false);

  const user = auth.currentUser;

  useEffect(() => {
    if (!user) return;

    const fetchData = async () => {
      try {
        // Fetch User Doc
        const userDocRef = doc(db, 'users', user.uid);
        const userDocSnap = await getDoc(userDocRef);
        if (userDocSnap.exists()) {
          setUserClass(userDocSnap.data().class || 'none');
          setProfilePhotoUrl(userDocSnap.data().profilePhotoUrl || null);
        }

        // Fetch Results
        const resultsQuery = query(
          collection(db, 'results'),
          where('userId', '==', user.uid)
        );
        const resultsSnapshot = await getDocs(resultsQuery);
        const fetchedResults: UserResult[] = [];
        resultsSnapshot.forEach((doc) => {
          const data = doc.data();
          fetchedResults.push({
            id: doc.id,
            score: data.score,
            totalQuestions: data.totalQuestions,
            createdAt: data.createdAt
          });
        });
        // Sort in JS to avoid composite index requirement
        fetchedResults.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setResults(fetchedResults);

        // Fetch Certificates
        const certsQuery = query(
          collection(db, 'certificates'),
          where('userId', '==', user.uid)
        );
        const certsSnapshot = await getDocs(certsQuery);
        const fetchedCerts: Certificate[] = [];
        certsSnapshot.forEach((doc) => {
          const data = doc.data();
          fetchedCerts.push({
            id: doc.id,
            title: data.title,
            url: data.url,
            createdAt: data.createdAt
          });
        });
        // Sort in JS to avoid composite index requirement
        fetchedCerts.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setCertificates(fetchedCerts);

      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, 'profile_data');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [user]);

  const handleLogoutClick = async () => {
    try {
      await logout();
      onLogout();
    } catch (error) {
      console.error("Logout error", error);
    }
  };

  const handleComplaintSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaintTitle || !complaintDesc || !user) return;
    setIsSubmittingComplaint(true);
    try {
      await submitComplaint(user.uid, user.displayName || 'Unknown', complaintTitle, complaintDesc);
      setComplaintTitle('');
      setComplaintDesc('');
      setComplaintSuccess(true);
      setTimeout(() => setComplaintSuccess(false), 3000);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'complaints');
    } finally {
      setIsSubmittingComplaint(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    
    try {
      setLoading(true);
      const url = await compressImageToBase64(file, 200, 0.7); // Low res for profile picture
      await updateUserPhoto(user.uid, url);
      setProfilePhotoUrl(url);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'users');
    } finally {
      setLoading(false);
    }
  };

  const handleClassChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    if (!user) return;
    const newClass = e.target.value;
    try {
      setUserClass(newClass);
      await saveUser(user.uid, user.displayName || 'Unknown', user.email || '', newClass);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'users');
    }
  };

  if (!user) return null;

  return (
    <motion.div
      initial={{ opacity: 0, x: 50 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -50 }}
      className="min-h-screen bg-slate-50 p-4 md:p-8"
    >
      <div className="max-w-2xl mx-auto">
        <button
          onClick={onBack}
          className="flex items-center text-slate-500 hover:text-slate-800 mb-6 transition-colors"
        >
          <ArrowLeft className="w-5 h-5 mr-2" />
          मागे जा
        </button>

        {/* Profile Header */}
        <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100 mb-6 flex flex-col md:flex-row items-center md:items-start space-y-4 md:space-y-0 md:space-x-6">
          <div className="relative group">
            <div className="w-24 h-24 bg-indigo-100 rounded-full flex items-center justify-center overflow-hidden border-4 border-white shadow-lg">
              {profilePhotoUrl || user.photoURL ? (
                <img src={profilePhotoUrl || user.photoURL} alt="Profile" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
              ) : (
                <span className="text-4xl font-bold text-indigo-500">{user.displayName?.charAt(0) || 'U'}</span>
              )}
            </div>
            <label className="absolute bottom-0 right-0 bg-indigo-600 text-white p-2 rounded-full cursor-pointer shadow-md hover:bg-indigo-700 transition-colors">
              <Camera className="w-4 h-4" />
              <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
            </label>
          </div>
          <div className="text-center md:text-left flex-1">
            <h1 className="text-2xl font-bold text-slate-800">{user.displayName}</h1>
            <p className="text-slate-500">{user.email}</p>
            <div className="mt-3 flex flex-wrap gap-2 justify-center md:justify-start items-center">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                Google Verified
              </span>
              
              <div className="ml-2 flex items-center shadow-sm border border-slate-200 rounded-full bg-slate-50 px-2 pl-3 select-none">
                <span className="text-xs text-slate-500 font-medium mr-2">वर्ग:</span>
                <select 
                  value={userClass}
                  onChange={handleClassChange}
                  className="bg-transparent py-1 pr-2 text-xs font-bold text-slate-800 outline-none appearance-none"
                >
                  <option value="none">निवडा</option>
                  <option value="9th">9th</option>
                  <option value="10th">10th</option>
                  <option value="11th">11th</option>
                  <option value="12th">12th</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* Quiz Marks Section */}
            <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100">
              <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center">
                <FileText className="w-5 h-5 mr-2 text-indigo-500" />
                माझे निकाल (Quiz Marks)
              </h2>
              
              {results.length === 0 ? (
                <p className="text-slate-500 text-sm">तुम्ही अद्याप कोणतीही क्विझ सोडवलेली नाही.</p>
              ) : (
                <div className="space-y-3">
                  {results.map(result => (
                    <div key={result.id} className="flex justify-between items-center p-3 bg-slate-50 rounded-xl border border-slate-100">
                      <div>
                        <p className="font-medium text-slate-700">क्विझ स्कोअर</p>
                        <p className="text-xs text-slate-400">{new Date(result.createdAt).toLocaleDateString('mr-IN')}</p>
                      </div>
                      <div className="text-right">
                        <span className="text-lg font-bold text-indigo-600">{result.score}</span>
                        <span className="text-sm text-slate-500"> / {result.totalQuestions}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Complaint Section */}
            <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100">
              <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center">
                <MessageSquare className="w-5 h-5 mr-2 text-rose-500" />
                तक्रार नोंदवा (Complain/Feedback)
              </h2>
              {complaintSuccess ? (
                <div className="p-4 bg-emerald-50 text-emerald-700 rounded-xl border border-emerald-100 text-center">
                  तुमची तक्रार यशस्वीरित्या नोंदवली गेली आहे.
                </div>
              ) : (
                <form onSubmit={handleComplaintSubmit} className="space-y-4">
                  <input
                    type="text"
                    required
                    placeholder="तक्रारीचा विषय (Title)"
                    value={complaintTitle}
                    onChange={(e) => setComplaintTitle(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-800 focus:ring-2 focus:ring-rose-500 outline-none"
                  />
                  <textarea
                    required
                    placeholder="तक्रारीचा तपशील (Description)"
                    value={complaintDesc}
                    onChange={(e) => setComplaintDesc(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-800 focus:ring-2 focus:ring-rose-500 outline-none h-24 resize-none"
                  />
                  <button
                    type="submit"
                    disabled={isSubmittingComplaint}
                    className="w-full flex justify-center items-center py-3 bg-slate-800 text-white rounded-xl font-medium hover:bg-slate-700 disabled:opacity-50"
                  >
                    {isSubmittingComplaint ? <Loader2 className="w-5 h-5 animate-spin" /> : 'तक्रार पाठवा'}
                  </button>
                </form>
              )}
            </div>

            {/* Certificates Section */}
            <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100">
              <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center">
                <Award className="w-5 h-5 mr-2 text-amber-500" />
                माझे सर्टिफिकेट्स (Certificates)
              </h2>
              
              {certificates.length === 0 ? (
                <p className="text-slate-500 text-sm">तुमच्यासाठी अद्याप कोणतेही सर्टिफिकेट उपलब्ध नाही.</p>
              ) : (
                <div className="space-y-3">
                  {certificates.map(cert => (
                    <a 
                      key={cert.id} 
                      href={cert.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex justify-between items-center p-4 bg-amber-50 rounded-xl border border-amber-100 hover:bg-amber-100 transition-colors group"
                    >
                      <div className="flex items-center">
                        <Award className="w-6 h-6 text-amber-500 mr-3" />
                        <div>
                          <p className="font-medium text-amber-900">{cert.title}</p>
                          <p className="text-xs text-amber-700/70">{new Date(cert.createdAt).toLocaleDateString('mr-IN')}</p>
                        </div>
                      </div>
                      <Download className="w-5 h-5 text-amber-600 opacity-50 group-hover:opacity-100 transition-opacity" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Logout Button */}
        <button
          onClick={handleLogoutClick}
          className="w-full mt-8 flex items-center justify-center py-4 px-4 border border-rose-200 rounded-2xl shadow-sm text-lg font-medium text-rose-600 bg-rose-50 hover:bg-rose-100 focus:outline-none transition-all"
        >
          <LogOut className="w-5 h-5 mr-2" />
          लॉग आउट (Logout)
        </button>
      </div>
    </motion.div>
  );
};