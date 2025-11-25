import React, { useState, useEffect, useRef } from 'react';
import { Calendar, Clock, MapPin, User, Phone, DollarSign, Image as ImageIcon, Plus, Trash2, ChevronLeft, ChevronRight, List, Grid, Upload, X, Check } from 'lucide-react';

// --- IMPORTANTE: PEGA AQUÍ TUS DATOS DE FIREBASE ---
// Borra las comillas vacías y pon los datos que copiaste de Firebase
const firebaseConfig = {
  apiKey: "AIzaSyDI7qfCjTynxVw2r6cFb9ooFEiwQOWdm8o",
  authDomain: "agenda---negocio.firebaseapp.com",
  projectId: "agenda---negocio",
  storageBucket: "agenda---negocio.firebasestorage.app",
  messagingSenderId: "583133086556",
  appId: "1:583133086556:web:69bb33e8602f3d2a08f799"
};
// --------------------------------------------------

import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, addDoc, onSnapshot, deleteDoc, doc, updateDoc } from 'firebase/firestore';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
// Usamos una colección fija para tu negocio
const appId = 'mi-negocio-app'; 

// --- UTILIDADES (Compresión de Imagen) ---
const compressImage = (file) => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = (event) => {
            const img = new Image();
            img.src = event.target.result;
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const MAX_SIZE = 800; 
                let width = img.width;
                let height = img.height;

                if (width > height) {
                    if (width > MAX_SIZE) { height *= MAX_SIZE / width; width = MAX_SIZE; }
                } else {
                    if (height > MAX_SIZE) { width *= MAX_SIZE / height; height = MAX_SIZE; }
                }
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);
                resolve(canvas.toDataURL('image/jpeg', 0.7)); 
            };
            img.onerror = (err) => reject(err);
        };
        reader.onerror = (err) => reject(err);
    });
};

// --- COMPONENTES UI ---
const Button = ({ children, onClick, variant = 'primary', className = '', type = 'button', disabled = false }) => {
  const baseStyles = "px-4 py-2 rounded-lg font-medium transition-all flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50 disabled:pointer-events-none";
  const variants = {
    primary: "bg-indigo-600 text-white hover:bg-indigo-700 shadow-md hover:shadow-lg",
    secondary: "bg-white text-gray-700 border border-gray-200 hover:bg-gray-50",
    danger: "bg-red-50 text-red-600 hover:bg-red-100",
    ghost: "text-gray-500 hover:bg-gray-100"
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={`${baseStyles} ${variants[variant]} ${className}`}>
      {children}
    </button>
  );
};

const InputGroup = ({ icon: Icon, label, ...props }) => (
  <div className="mb-4">
    <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
    <div className="relative">
      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
        <Icon className="h-5 w-5 text-gray-400" />
      </div>
      <input
        className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm transition-shadow placeholder-gray-400"
        {...props}
      />
    </div>
  </div>
);

// --- COMPONENTE PRINCIPAL ---
export default function App() {
  const [user, setUser] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState('list'); 
  const [selectedDate, setSelectedDate] = useState(new Date());
  const fileInputRef = useRef(null);
  
  const [formData, setFormData] = useState({
    clientName: '', clientPhone: '', location: '', price: '', date: '', time: '', photoUrl: '', notes: ''
  });
  const [isCompressing, setIsCompressing] = useState(false);

  useEffect(() => {
    // Login anónimo simple para producción
    signInAnonymously(auth).catch(console.error);
    const unsubscribe = onAuthStateChanged(auth, setUser);
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;
    // Guardamos en la colección del usuario autenticado
    const q = collection(db, 'users', user.uid, 'appointments');
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      data.sort((a, b) => new Date(a.datetime) - new Date(b.datetime));
      setAppointments(data);
      setLoading(false);
    }, (error) => { console.error(error); setLoading(false); });
    return () => unsubscribe();
  }, [user]);

  const handleImageSelect = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { alert('Solo imágenes'); return; }

    setIsCompressing(true);
    try {
        const compressedBase64 = await compressImage(file);
        setFormData({ ...formData, photoUrl: compressedBase64 });
    } catch (error) { console.error("Error:", error); alert("Error al procesar imagen."); } finally { setIsCompressing(false); }
  };
  
  const clearImage = () => {
      setFormData({ ...formData, photoUrl: '' });
      if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!user) return;
    const fullDateTime = `${formData.date}T${formData.time}`;
    try {
      await addDoc(collection(db, 'users', user.uid, 'appointments'), {
        ...formData, datetime: fullDateTime, createdAt: new Date().toISOString(), status: 'pending'
      });
      setFormData({ clientName: '', clientPhone: '', location: '', price: '', date: '', time: '', photoUrl: '', notes: '' });
      setView('list');
    } catch (err) { alert("Error al guardar."); console.error(err); }
  };

  const handleDelete = async (id) => {
    if (!user || !window.confirm("¿Eliminar cita?")) return;
    await deleteDoc(doc(db, 'users', user.uid, 'appointments', id));
  };

  const handleStatusToggle = async (appt) => {
    if (!user) return;
    await updateDoc(doc(db, 'users', user.uid, 'appointments', appt.id), {
        status: appt.status === 'completed' ? 'pending' : 'completed'
    });
  };

  const renderCalendar = () => {
    const year = selectedDate.getFullYear(); const month = selectedDate.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDay = new Date(year, month, 1).getDay();
    const days = [];
    for (let i = 0; i < firstDay; i++) days.push(<div key={`e-${i}`} className="h-16 sm:h-24 bg-gray-50 border border-gray-100"></div>);
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dayAppts = appointments.filter(a => a.datetime.startsWith(dateStr));
      
      days.push(
        <div key={d} className={`min-h-[4rem] sm:min-h-[6rem] border border-gray-100 p-1 relative transition-colors ${dayAppts.length > 0 ? 'bg-indigo-50' : 'bg-white'}`}>
          <span className={`text-sm font-bold ${dayAppts.length > 0 ? 'text-indigo-600' : 'text-gray-400'}`}>{d}</span>
          <div className="flex flex-col gap-1 mt-1">
            {dayAppts.map((a, i) => (
               <div key={i} className={`w-2 h-2 rounded-full ${a.status === 'completed' ? 'bg-green-400' : 'bg-indigo-500'} mx-auto sm:mx-0`}></div>
            ))}
          </div>
        </div>
      );
    }
    return (
      <div className="animate-fade-in bg-white rounded-xl shadow-sm overflow-hidden">
        <div className="flex justify-between items-center p-4 border-b border-gray-100">
          <button onClick={() => setSelectedDate(new Date(year, month - 1, 1))} className="p-2 hover:bg-gray-100 rounded-full"><ChevronLeft size={20}/></button>
          <h2 className="font-bold capitalize text-lg text-gray-800">{selectedDate.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}</h2>
          <button onClick={() => setSelectedDate(new Date(year, month + 1, 1))} className="p-2 hover:bg-gray-100 rounded-full"><ChevronRight size={20}/></button>
        </div>
        <div className="grid grid-cols-7 text-center bg-gray-50 py-2 text-xs font-bold text-gray-500 uppercase">
          {['Do','Lu','Ma','Mi','Ju','Vi','Sa'].map(d=><div key={d}>{d}</div>)}
        </div>
        <div className="grid grid-cols-7">{days}</div>
      </div>
    );
  };

  const renderList = () => {
    if (appointments.length === 0) return (
        <div className="flex flex-col items-center justify-center h-[60vh] text-gray-400 animate-fade-in">
            <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mb-4"><Calendar className="w-8 h-8 text-gray-300" /></div>
            <p className="text-lg font-medium text-gray-500">Agenda vacía</p>
        </div>
    );
    return (
      <div className="space-y-4 pb-24 animate-slide-up">
        {appointments.map((appt) => {
          const dateObj = new Date(appt.datetime);
          const isCompleted = appt.status === 'completed';
          return (
            <div key={appt.id} className={`bg-white rounded-xl shadow-sm overflow-hidden transition-all ${isCompleted ? 'opacity-75' : ''}`}>
              <div className={`p-4 border-l-4 ${isCompleted ? 'border-green-500 bg-gray-50' : 'border-indigo-500 bg-white'}`}>
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <h3 className={`font-bold text-lg ${isCompleted ? 'line-through text-gray-500' : 'text-gray-900'}`}>{appt.clientName}</h3>
                      <div className="flex items-center text-sm text-gray-500 mt-1">
                        <Clock className="w-3.5 h-3.5 mr-1.5" />
                        <span className="capitalize">{dateObj.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'long' })} • {appt.datetime.split('T')[1]}</span>
                      </div>
                    </div>
                    <button onClick={() => handleStatusToggle(appt)} className={`p-2 rounded-full ${isCompleted ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-400'}`}><Check size={18} /></button>
                  </div>
                  <div className="space-y-2 mt-3">
                    {appt.clientPhone && <div className="flex items-center text-sm text-gray-600"><Phone className="w-3.5 h-3.5 mr-2 text-gray-400"/> {appt.clientPhone}</div>}
                    {appt.location && <div className="flex items-center text-sm text-gray-600"><MapPin className="w-3.5 h-3.5 mr-2 text-gray-400"/> {appt.location}</div>}
                    {appt.price && <div className="flex items-center text-sm font-medium text-indigo-600"><DollarSign className="w-3.5 h-3.5 mr-2 text-indigo-400" /> {appt.price}</div>}
                  </div>
                  {appt.photoUrl && (
                    <div className="mt-4 relative group">
                        <div className="h-48 w-full rounded-lg overflow-hidden bg-gray-100 border border-gray-200">
                           <img src={appt.photoUrl} alt="Referencia" className="w-full h-full object-cover" />
                        </div>
                    </div>
                  )}
                  {appt.notes && <div className="mt-3 p-3 bg-yellow-50 rounded-lg text-xs text-yellow-800 italic border border-yellow-100">"{appt.notes}"</div>}
                  <div className="mt-4 pt-3 border-t border-gray-100 flex justify-end">
                      <button onClick={() => handleDelete(appt.id)} className="flex items-center text-xs text-red-400 hover:text-red-600 px-2 py-1 rounded hover:bg-red-50 transition-colors"><Trash2 className="w-3.5 h-3.5 mr-1" /> Eliminar</button>
                  </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderForm = () => (
    <div className="bg-white rounded-xl shadow-lg p-6 animate-slide-up pb-24">
      <div className="flex items-center mb-6 border-b border-gray-100 pb-4">
        <button onClick={() => setView('list')} className="mr-3 text-gray-500 p-2 rounded-full hover:bg-gray-100"><ChevronLeft /></button>
        <h2 className="text-xl font-bold text-gray-800">Nueva Cita</h2>
      </div>
      <form onSubmit={handleSave} className="space-y-5">
        <InputGroup icon={User} label="Nombre del Cliente" required value={formData.clientName} onChange={e => setFormData({...formData, clientName: e.target.value})} />
        <div className="grid grid-cols-2 gap-4">
           <InputGroup icon={Phone} label="Teléfono" type="tel" value={formData.clientPhone} onChange={e => setFormData({...formData, clientPhone: e.target.value})} />
           <InputGroup icon={DollarSign} label="Precio ($)" type="number" value={formData.price} onChange={e => setFormData({...formData, price: e.target.value})} />
        </div>
        <InputGroup icon={MapPin} label="Dirección" value={formData.location} onChange={e => setFormData({...formData, location: e.target.value})} />
        <div className="grid grid-cols-2 gap-4">
            <InputGroup icon={Calendar} label="Fecha" type="date" required value={formData.date} onChange={e => setFormData({...formData, date: e.target.value})} />
            <InputGroup icon={Clock} label="Hora" type="time" required value={formData.time} onChange={e => setFormData({...formData, time: e.target.value})} />
        </div>
        <div className="bg-gray-50 p-4 rounded-xl border border-gray-200">
            <label className="block text-sm font-bold text-gray-700 mb-2 flex items-center"><ImageIcon className="w-4 h-4 mr-2 text-indigo-600"/> Foto de Referencia</label>
            <input type="file" accept="image/*" ref={fileInputRef} onChange={handleImageSelect} className="hidden" />
            {!formData.photoUrl && !isCompressing && (
                <button type="button" onClick={() => fileInputRef.current.click()} className="w-full py-6 border-2 border-dashed border-gray-300 rounded-lg text-gray-500 hover:border-indigo-500 hover:bg-indigo-50 flex flex-col items-center justify-center gap-2">
                    <Upload className="w-8 h-8 mb-1" /><span className="text-sm font-medium">Subir foto</span>
                </button>
            )}
            {isCompressing && <div className="text-center text-indigo-600 text-xs">Procesando...</div>}
            {formData.photoUrl && !isCompressing && (
                <div className="relative rounded-lg overflow-hidden border border-gray-200 bg-white shadow-sm">
                    <img src={formData.photoUrl} alt="Previsualización" className="w-full h-48 object-contain bg-black/5" />
                    <button type="button" onClick={clearImage} className="absolute top-2 right-2 bg-white text-red-500 p-1.5 rounded-full shadow-md hover:bg-red-50"><X size={16} /></button>
                </div>
            )}
        </div>
        <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notas</label>
            <textarea className="block w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-indigo-500 sm:text-sm" rows="2" value={formData.notes} onChange={e => setFormData({...formData, notes: e.target.value})}></textarea>
        </div>
        <Button type="submit" variant="primary" className="w-full py-4 text-lg shadow-lg" disabled={isCompressing}>{isCompressing ? '...' : 'Guardar'}</Button>
      </form>
    </div>
  );

  if (loading) return <div className="flex flex-col items-center justify-center h-screen bg-gray-50 text-indigo-600 font-medium">Cargando...</div>;

  return (
    <div className="min-h-screen bg-gray-100 font-sans text-gray-900 relative pb-20">
      <div className="bg-indigo-600 text-white pt-8 pb-12 px-6 shadow-lg rounded-b-[2.5rem] relative z-0">
        <div className="max-w-lg mx-auto flex justify-between items-end">
            <div><p className="text-indigo-200 text-xs font-bold uppercase tracking-wider mb-1">Bienvenido</p><h1 className="text-2xl font-bold leading-none">Mi Negocio</h1></div>
            <div className="bg-white/20 backdrop-blur-sm p-2 rounded-full"><User className="w-5 h-5 text-white" /></div>
        </div>
      </div>
      <main className="max-w-lg mx-auto px-4 relative z-10 -mt-8">
        {view === 'list' && renderList()}
        {view === 'calendar' && renderCalendar()}
        {view === 'new' && renderForm()}
      </main>
       <div className="fixed bottom-0 left-0 right-0 bg-white shadow-[0_-4px_20px_rgba(0,0,0,0.05)] border-t border-gray-100 flex justify-around items-end z-50 pb-safe pt-2 px-2 h-[80px]">
          <button onClick={() => setView('list')} className={`flex-1 flex flex-col items-center justify-center pb-4 ${view === 'list' ? 'text-indigo-600' : 'text-gray-400'}`}><List className="w-6 h-6 mb-1" /><span className="text-[10px] font-bold">Agenda</span></button>
          <div className="relative -top-8"><button onClick={() => setView('new')} className="w-16 h-16 bg-indigo-600 text-white rounded-full shadow-xl flex items-center justify-center border-4 border-gray-100 hover:scale-105 transition-all"><Plus className="w-8 h-8" /></button></div>
          <button onClick={() => setView('calendar')} className={`flex-1 flex flex-col items-center justify-center pb-4 ${view === 'calendar' ? 'text-indigo-600' : 'text-gray-400'}`}><Grid className="w-6 h-6 mb-1" /><span className="text-[10px] font-bold">Mes</span></button>
        </div>
    </div>
  );
}