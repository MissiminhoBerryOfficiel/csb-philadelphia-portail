import React, { useState, useEffect } from 'react';
import {
  LogOut, Users, BookOpen, FileText, Lock, Unlock, Mail, CheckCircle2,
  AlertCircle, Printer, UserPlus, PlusCircle, Save, Trash2, Edit3,
  ShieldCheck, GraduationCap, ArrowLeft, Wallet, Receipt,
  BarChart3, Calendar, Sliders, Download, RefreshCw, Clock, Percent,
} from 'lucide-react';
import axios from 'axios';
import api from './services/api';

interface User {
  id: string;
  matricule: string;
  fullName: string;
  email: string;
  role: 'SUPER_ADMIN' | 'ADMIN' | 'TEACHER' | 'SECRETARY' | 'ACCOUNTANT';
  phone?: string;
  subjectsTaught?: {
    subjectId: string;
    subject: {
      id: string;
      name: string;
      class: { id: string; name: string; cycle?: 'PRIMAIRE' | 'SECONDAIRE' };
    };
  }[];
}

interface PaymentRecord {
  id: string;
  receiptNumber: string;
  amount: number;
  paymentType: string;
  paymentMethod: string;
  note?: string;
  paidAt: string;
}

interface StudentDiscount {
  amount: number;
  reason: string;
  note?: string;
}

interface Student {
  id: string;
  matricule: string;
  lastName: string;
  firstName: string;
  birthDate: string;
  gender: string;
  isRepeating: boolean;
  payments?: PaymentRecord[];
}

interface Subject {
  id: string;
  name: string;
  code: string;
  coefficient: number;
}

interface SchoolClass {
  id: string;
  name: string;
  cycle?: 'PRIMAIRE' | 'SECONDAIRE';
  tuitionFee?: number;
  inscriptionFee?: number;
  students: Student[];
  subjects: Subject[];
}

interface GeneralExpenseRecord {
  id: string;
  label: string;
  category: string;
  amount: number;
  paymentMethod: string;
  beneficiary?: string;
  reference?: string;
  expenseDate: string;
}

interface AccountingOverview {
  classes: SchoolClass[];
  expenses: GeneralExpenseRecord[];
  stats: {
    totalStudents: number;
    primaireStudents: number;
    secondaireStudents: number;
    boysCount: number;
    girlsCount: number;
    repeatingCount: number;
    totalExpectedRevenue: number;
    totalCollectedRevenue: number;
    totalRemainingRevenue: number;
    totalExpenses: number;
    netBalance: number;
    classStats: {
      id: string;
      name: string;
      cycle: 'PRIMAIRE' | 'SECONDAIRE';
      tuitionFee: number;
      inscriptionFee: number;
      studentCount: number;
      boys: number;
      girls: number;
      expected: number;
      collected: number;
      remaining: number;
    }[];
  };
}

interface GradeRecord {
  id?: string;
  studentId?: string;
  subjectId: string;
  coefficient: number;
  interrogation: number;
  devoir1: number;
  devoir2: number;
  appreciation: string;
  status: string;
}

interface ParentBulletinData {
  student: {
    id: string;
    matricule: string;
    lastName: string;
    firstName: string;
    isRepeating: boolean;
    className: string;
    classSize: number;
  };
  trimester: 'T1' | 'T2' | 'T3';
  rows: {
    id: string;
    code?: string;
    name: string;
    coefficient: number;
    interrogation: number;
    devoir1: number;
    devoir2: number;
    moyTrim: number;
    moyCoef: number;
    rang?: string;
    appreciation: string;
  }[];
  totalCoef: number;
  totalMoyCoef: number;
  moyenneTrimestrielle: number;
  rangGeneral?: string;
  forteMoyenne?: number;
  faibleMoyenne?: number;
  moyT1?: number;
  moyT2?: number;
  moyAnnuelle?: number;
  rangAnnuel?: string;
  forteMoyAnnuelle?: number;
  faibleMoyAnnuelle?: number;
}

interface TeacherAccessControl {
  isClosed: boolean;
  deadline: string;
}

const ACADEMIC_YEARS = ['2026-2027', '2027-2028', '2028-2029', '2029-2030'];

const OFFICIAL_SUBJECT_ORDER = [
  'LECT_ORT', 'COM_FR', 'HIST_GEO', 'LV1_ANG', 'LV2_ESP', 'MATH',
  'SVT', 'PHILO', 'PCT', 'INFO', 'ALL', 'ECO', 'EPS', 'COND',
];

const sortSubjectsOfficial = <T extends { code?: string; name: string }>(list: T[]): T[] => {
  return [...list].sort((a, b) => {
    const idxA = a.code ? OFFICIAL_SUBJECT_ORDER.indexOf(a.code) : -1;
    const idxB = b.code ? OFFICIAL_SUBJECT_ORDER.indexOf(b.code) : -1;
    if (idxA === -1 && idxB === -1) return a.name.localeCompare(b.name);
    if (idxA === -1) return 1;
    if (idxB === -1) return -1;
    return idxA - idxB;
  });
};

const formatClassShortCode = (className: string): string => {
  const clean = className
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  if (/^6/i.test(clean)) return clean.replace(/6eme/i, '6e').replace(/\s+/g, '');
  if (/^5/i.test(clean)) return clean.replace(/5eme/i, '5e').replace(/\s+/g, '');
  if (/^4/i.test(clean)) return clean.replace(/4eme/i, '4e').replace(/\s+/g, '');
  if (/^3/i.test(clean)) return clean.replace(/3eme/i, '3e').replace(/\s+/g, '');
  if (/^2/i.test(clean)) return clean.replace(/2nde|2de|seconde/i, '2nde').replace(/\s+/g, '');
  if (/^1/i.test(clean)) return clean.replace(/1ere|premiere/i, '1').replace(/\s+/g, '');
  if (/^t/i.test(clean)) return clean.replace(/terminale|tle/i, 'T').replace(/\s+/g, '').toUpperCase();
  return clean.replace(/\s+/g, '').toUpperCase();
};

const generateAutoMatricule = (
  cls: SchoolClass | undefined,
  allClasses: SchoolClass[],
  yearStr: string
): string => {
  if (!cls) return '';
  const yearShort = yearStr.slice(2, 4) || '26';
  const targetCycle = cls.cycle || 'SECONDAIRE';
  const cycleLetter = targetCycle === 'PRIMAIRE' ? 'P' : 'S';
  const classCode = formatClassShortCode(cls.name);
  const prefix = `PHIL${yearShort}${cycleLetter}-${classCode}-`;

  const sameCycleClasses = allClasses.filter((c) => (c.cycle || 'SECONDAIRE') === targetCycle);
  let maxGlobalSeq = 0;
  let totalCycleStudents = 0;

  sameCycleClasses.forEach((c) => {
    totalCycleStudents += c.students.length;
    c.students.forEach((st) => {
      const match = st.matricule.match(/(\d+)$/);
      if (match) {
        const n = parseInt(match[1], 10);
        if (n > maxGlobalSeq) maxGlobalSeq = n;
      }
    });
  });

  const nextSeq = String(Math.max(maxGlobalSeq, totalCycleStudents) + 1).padStart(3, '0');
  return `${prefix}${nextSeq}`;
};

const getAutoSubjectAppreciation = (avg: number): string => {
  if (avg >= 18) return 'Excellent';
  if (avg >= 16) return 'Très Bien';
  if (avg >= 14) return 'Bien';
  if (avg >= 12) return 'Assez Bien';
  if (avg >= 10) return 'Passable';
  if (avg >= 8) return 'Insuffisant';
  if (avg >= 6) return 'Faible';
  return 'Très Faible';
};

const getAutoPrincipalAppreciation = (avg: number): string => {
  if (avg >= 16) return 'Excellent trimestre. Félicitations du Conseil.';
  if (avg >= 14) return 'Très bon travail. Continuez sur cette lancée.';
  if (avg >= 12) return 'Bon travail dans l’ensemble. Peut encore mieux faire.';
  if (avg >= 10) return 'Travail passable. Doit redoubler d’efforts.';
  if (avg >= 8) return 'Résultats insuffisants. Effort soutenu exigé.';
  return 'Travail très faible. Ressaisissez-vous rapidement.';
};

const formatRankLabel = (rank: number, isTie: boolean): string => {
  if (rank <= 0) return '-';
  const suffix = rank === 1 ? 'er' : 'ème';
  return `${rank}${suffix}${isTie ? ' ex' : ''}`;
};

const computeRankFromScores = (targetScore: number, allScores: number[]): string => {
  if (allScores.length === 0) return '-';
  const sorted = [...allScores].sort((a, b) => b - a);
  const firstIdx = sorted.findIndex((s) => Math.abs(s - targetScore) < 0.001);
  if (firstIdx === -1) return '-';
  const countSame = sorted.filter((s) => Math.abs(s - targetScore) < 0.001).length;
  return formatRankLabel(firstIdx + 1, countSame > 1);
};

const isTeacherAccessBlocked = (ctrl: TeacherAccessControl): boolean => {
  if (ctrl.isClosed) return true;
  if (ctrl.deadline) {
    const limitDate = new Date(ctrl.deadline);
    if (!Number.isNaN(limitDate.getTime()) && new Date() > limitDate) {
      return true;
    }
  }
  return false;
};

const WatermarkOverlay: React.FC = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none select-none absolute inset-0 overflow-hidden z-0 flex flex-col justify-around opacity-[0.07]"
  >
    {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((rowIdx) => (
      <div
        key={rowIdx}
        className="whitespace-nowrap text-[18px] font-black tracking-[0.25em] text-[#0f294a] -rotate-24 flex justify-around"
      >
        <span>CSB PHILADELPHIA</span>
        <span>CSB PHILADELPHIA</span>
        <span>CSB PHILADELPHIA</span>
      </div>
    ))}
  </div>
);

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const [teacherAccessCtrl, setTeacherAccessCtrl] = useState<TeacherAccessControl>(() => {
    try {
      const saved = localStorage.getItem('csb_teacher_access_ctrl');
      return saved ? JSON.parse(saved) : { isClosed: false, deadline: '' };
    } catch {
      return { isClosed: false, deadline: '' };
    }
  });
  const [deadlineInput, setDeadlineInput] = useState<string>(teacherAccessCtrl.deadline || '');

  const [selectedYear, setSelectedYear] = useState<string>('2026-2027');
  const [portalMode, setPortalMode] = useState<'staff' | 'parent'>('staff');
  const [parentMatricule, setParentMatricule] = useState('');
  const [parentTrimester, setParentTrimester] = useState<'T1' | 'T2' | 'T3'>('T1');
  const [parentBulletin, setParentBulletin] = useState<ParentBulletinData | null>(null);
  const [parentLoading, setParentLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<
    'inscription' | 'grades' | 'bulletins' | 'frmInscription' | 'fraisGeneraux' | 'stats' | 'staff'
  >('inscription');

  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [trimester, setTrimester] = useState<'T1' | 'T2' | 'T3'>('T1');

  const [newClassName, setNewClassName] = useState('');
  const [newClassCycle, setNewClassCycle] = useState<'PRIMAIRE' | 'SECONDAIRE'>('SECONDAIRE');
  const [newClassInscriptionFee, setNewClassInscriptionFee] = useState('5000');
  const [newClassTuitionFee, setNewClassTuitionFee] = useState('60000');

  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [matricule, setMatricule] = useState('');
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [birthDate, setBirthDate] = useState('2012-05-10');
  const [gender, setGender] = useState('F');
  const [isRepeating, setIsRepeating] = useState(false);

  const [moyT1Val, setMoyT1Val] = useState('');
  const [moyT2Val, setMoyT2Val] = useState('');
  const [rangAnnuelVal, setRangAnnuelVal] = useState('');
  const [forteMoyAnnuelleVal, setForteMoyAnnuelleVal] = useState('');
  const [faibleMoyAnnuelleVal, setFaibleMoyAnnuelleVal] = useState('');
  const [councilDecisions, setCouncilDecisions] = useState({
    tableauHonneur: false,
    encouragements: false,
    felicitation: false,
    blame: false,
    exclu: false,
  });
  const [customPrincipalAppreciation, setCustomPrincipalAppreciation] = useState('');

  // --- COMPTABILITÉ, RÉDUCTIONS & FAMILLE NOMBREUSE ---
  const [accountingData, setAccountingData] = useState<AccountingOverview | null>(null);
  const [cycleFilter, setCycleFilter] = useState<'ALL' | 'PRIMAIRE' | 'SECONDAIRE'>('ALL');
  const [discountFilterOnly, setDiscountFilterOnly] = useState<boolean>(false);
  const [searchAccounting, setSearchAccounting] = useState('');
  const [payStudentId, setPayStudentId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payType, setPayType] = useState('SCOLARITE - 1ERE TRANCHE');
  const [payMethod, setPayMethod] = useState('ESPECES');
  const [payNote, setPayNote] = useState('');
  const [printedReceipt, setPrintedReceipt] = useState<any | null>(null);

  // État des réductions par élève (clé: studentId -> { amount, reason, note })
  const [discountsMap, setDiscountsMap] = useState<Record<string, StudentDiscount>>({});
  const [discStudentId, setDiscStudentId] = useState('');
  const [discMode, setDiscMode] = useState<'AMOUNT' | 'PERCENT'>('AMOUNT');
  const [discValue, setDiscValue] = useState('');
  const [discReason, setDiscReason] = useState('FAMILLE NOMBREUSE (FRATRIE)');
  const [discNote, setDiscNote] = useState('');

  const [feeClassId, setFeeClassId] = useState('');
  const [feeCycle, setFeeCycle] = useState<'PRIMAIRE' | 'SECONDAIRE'>('SECONDAIRE');
  const [feeInscription, setFeeInscription] = useState('0');
  const [feeTuition, setFeeTuition] = useState('0');

  const [expLabel, setExpLabel] = useState('');
  const [expCategory, setExpCategory] = useState('SALAIRES & VACATIONS');
  const [expAmount, setExpAmount] = useState('');
  const [expMethod, setExpMethod] = useState('ESPECES');
  const [expBeneficiary, setExpBeneficiary] = useState('');
  const [expReference, setExpReference] = useState('');
  const [expDate, setExpDate] = useState(new Date().toISOString().split('T')[0]);

  const [staffList, setStaffList] = useState<User[]>([]);
  const [staffFilter, setStaffFilter] = useState<'ALL' | 'PRIMAIRE' | 'SECONDAIRE' | 'ADMIN'>('ALL');
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [staffName, setStaffName] = useState('');
  const [staffTeacherCycle, setStaffTeacherCycle] = useState<'PRIMAIRE' | 'SECONDAIRE'>('SECONDAIRE');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffRole, setStaffRole] = useState<'TEACHER' | 'SECRETARY' | 'ACCOUNTANT' | 'ADMIN'>('TEACHER');
  const [staffPhone, setStaffPhone] = useState('');
  const [assigningTeacher, setAssigningTeacher] = useState<User | null>(null);
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([]);

  const [gradesMap, setGradesMap] = useState<Record<string, GradeRecord>>({});
  const [classAllGrades, setClassAllGrades] = useState<Record<string, Record<string, GradeRecord>>>({});

  const isDirection = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN';
  const isAccountant = user?.role === 'ACCOUNTANT';
  const canAccessAccounting = isDirection || isAccountant;
  const canInscribe = isDirection || user?.role === 'SECRETARY';

  // Charger les réductions sauvegardées pour l'année sélectionnée
  useEffect(() => {
    try {
      const saved = localStorage.getItem(`csb_discounts_${selectedYear}`);
      setDiscountsMap(saved ? JSON.parse(saved) : {});
    } catch {
      setDiscountsMap({});
    }
  }, [selectedYear]);

  const persistDiscounts = (nextMap: Record<string, StudentDiscount>) => {
    setDiscountsMap(nextMap);
    localStorage.setItem(`csb_discounts_${selectedYear}`, JSON.stringify(nextMap));
  };

  const loadTeacherAccessControl = async () => {
    try {
      const res = await api.get('/academic/teacher-access-control');
      if (res.data) {
        setTeacherAccessCtrl(res.data);
        setDeadlineInput(res.data.deadline || '');
        localStorage.setItem('csb_teacher_access_ctrl', JSON.stringify(res.data));
      }
    } catch {
      // Fallback localStorage
    }
  };

  useEffect(() => {
    loadTeacherAccessControl();
  }, []);

  useEffect(() => {
    const savedUser = localStorage.getItem('csb_user');
    if (savedUser) {
      const parsed: User = JSON.parse(savedUser);
      if (parsed.role === 'TEACHER' && isTeacherAccessBlocked(teacherAccessCtrl)) {
        localStorage.removeItem('csb_token');
        localStorage.removeItem('csb_user');
        setUser(null);
        setError("Accès suspendu : la date limite de saisie est dépassée ou la plateforme est fermée aux enseignants.");
        return;
      }
      setUser(parsed);
      if (parsed.role === 'TEACHER') setActiveTab('grades');
      else if (parsed.role === 'ACCOUNTANT') setActiveTab('frmInscription');
    }
  }, [teacherAccessCtrl]);

  const loadClasses = async (yr = selectedYear) => {
    try {
      const res = await api.get(`/academic/classes?year=${encodeURIComponent(yr)}`);
      const sortedClasses: SchoolClass[] = res.data.map((c: SchoolClass) => ({
        ...c,
        subjects: sortSubjectsOfficial(c.subjects || []),
      }));
      setClasses(sortedClasses);

      if (sortedClasses.length > 0) {
        const targetClass = sortedClasses.find((c) => c.id === selectedClassId) || sortedClasses[0];
        setSelectedClassId(targetClass.id);
        if (!feeClassId) {
          setFeeClassId(targetClass.id);
          setFeeCycle(targetClass.cycle || 'SECONDAIRE');
          setFeeInscription(String(targetClass.inscriptionFee || 0));
          setFeeTuition(String(targetClass.tuitionFee || 0));
        }
        if (targetClass.students.length > 0) {
          const targetStud = targetClass.students.find((s) => s.id === selectedStudentId) || targetClass.students[0];
          setSelectedStudentId(targetStud.id);
        } else {
          setSelectedStudentId('');
        }
      } else {
        setSelectedClassId('');
        setSelectedStudentId('');
      }
    } catch (e) {
      console.error(e);
    }
  };

  const loadAccounting = async (yr = selectedYear) => {
    if (!user || user.role === 'TEACHER') return;
    try {
      const res = await api.get(`/accounting/overview?year=${encodeURIComponent(yr)}`);
      setAccountingData(res.data);
      if (res.data.classes?.length > 0) {
        const cls = res.data.classes.find((c: SchoolClass) => c.id === feeClassId) || res.data.classes[0];
        setFeeClassId(cls.id);
        setFeeCycle(cls.cycle || 'SECONDAIRE');
        setFeeInscription(String(cls.inscriptionFee || 0));
        setFeeTuition(String(cls.tuitionFee || 0));
      }
    } catch {
      setAccountingData(null);
    }
  };

  const loadStaff = async () => {
    if (!isDirection) return;
    try {
      const res = await api.get('/academic/staff');
      setStaffList(res.data);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    if (user) {
      loadClasses(selectedYear);
      loadAccounting(selectedYear);
      if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN') {
        loadStaff();
      }
    }
  }, [user, selectedYear]);

  const currentClass = classes.find((c) => c.id === selectedClassId);
  const currentStudent = currentClass?.students.find((s) => s.id === selectedStudentId);

  useEffect(() => {
    if (!editingStudentId && currentClass) {
      setMatricule(generateAutoMatricule(currentClass, classes, selectedYear));
    }
  }, [selectedClassId, selectedYear, classes, editingStudentId]);

  const loadClassAndStudentGrades = async (cls: SchoolClass | undefined, studId: string, trim: 'T1' | 'T2' | 'T3') => {
    if (!cls || !studId) return;
    try {
      const perStudentResults = await Promise.all(
        cls.students.map(async (st) => {
          const r = await api.get(`/academic/grades/${st.id}/${trim}`);
          const sMap: Record<string, GradeRecord> = {};
          cls.subjects.forEach((subj) => {
            const found = r.data.find((g: any) => g.subjectId === subj.id);
            sMap[subj.id] = found
              ? {
                  id: found.id,
                  studentId: st.id,
                  subjectId: subj.id,
                  coefficient: found.coefficient ?? subj.coefficient ?? 0,
                  interrogation: found.interrogation ?? 0,
                  devoir1: found.devoir1 ?? 0,
                  devoir2: found.devoir2 ?? 0,
                  appreciation: found.appreciation ?? '',
                  status: found.status,
                }
              : {
                  studentId: st.id,
                  subjectId: subj.id,
                  coefficient: subj.coefficient ?? 0,
                  interrogation: 0,
                  devoir1: 0,
                  devoir2: 0,
                  appreciation: '',
                  status: 'DRAFT',
                };
          });
          return { studentId: st.id, map: sMap };
        })
      );

      const allMap: Record<string, Record<string, GradeRecord>> = {};
      perStudentResults.forEach((item) => {
        allMap[item.studentId] = item.map;
      });
      setClassAllGrades(allMap);
      if (allMap[studId]) {
        setGradesMap(allMap[studId]);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    if (selectedStudentId && currentClass) {
      loadClassAndStudentGrades(currentClass, selectedStudentId, trimester);
    }
  }, [selectedStudentId, trimester, selectedClassId, classes]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const response = await api.post('/auth/login', { email, password });
      const { token, user: loggedUser } = response.data;

      if (loggedUser.role === 'TEACHER' && isTeacherAccessBlocked(teacherAccessCtrl)) {
        setError("Accès refusé : la plateforme est actuellement fermée aux enseignants ou la date limite est dépassée.");
        setLoading(false);
        return;
      }

      localStorage.setItem('csb_token', token);
      localStorage.setItem('csb_user', JSON.stringify(loggedUser));
      setUser(loggedUser);
      setEmail('');
      setPassword('');
      if (loggedUser.role === 'TEACHER') setActiveTab('grades');
      else if (loggedUser.role === 'ACCOUNTANT') setActiveTab('frmInscription');
      else setActiveTab('inscription');
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.message || 'Email ou mot de passe incorrect.');
      } else {
        setError('Erreur de connexion au serveur.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSaveTeacherAccessControl = async (nextClosed: boolean, nextDeadline: string) => {
    setError('');
    setSuccessMsg('');
    const payload: TeacherAccessControl = { isClosed: nextClosed, deadline: nextDeadline };
    setTeacherAccessCtrl(payload);
    localStorage.setItem('csb_teacher_access_ctrl', JSON.stringify(payload));
    try {
      await api.post('/academic/teacher-access-control', payload);
    } catch {
      // Sauvegardé localement
    }
    setSuccessMsg(
      nextClosed
        ? 'Plateforme FERMÉE aux enseignants : aucun enseignant ne peut désormais se connecter.'
        : nextDeadline
        ? `Date limite d'accès enseignants enregistrée : ${new Date(nextDeadline).toLocaleString('fr-FR')}.`
        : 'Plateforme OUVERTE aux enseignants sans restriction de date.'
    );
  };

  const fetchParentBulletin = async (mat: string, trim: 'T1' | 'T2' | 'T3') => {
    if (!mat.trim()) return;
    setError('');
    setParentLoading(true);
    try {
      const res = await api.get(`/report-cards/public/${encodeURIComponent(mat.trim())}?trimester=${trim}`);
      setParentBulletin({ ...res.data, rows: sortSubjectsOfficial(res.data.rows || []) });
    } catch (err: unknown) {
      setParentBulletin(null);
      if (axios.isAxiosError(err)) setError(err.response?.data?.message || 'Matricule introuvable.');
      else setError('Impossible de joindre le serveur.');
    } finally {
      setParentLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('csb_token');
    localStorage.removeItem('csb_user');
    setUser(null);
    setEmail('');
    setPassword('');
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassName.trim()) return;
    try {
      const res = await api.post('/academic/classes', {
        name: newClassName.trim(),
        cycle: newClassCycle,
        inscriptionFee: Number(newClassInscriptionFee) || 0,
        tuitionFee: Number(newClassTuitionFee) || 0,
        yearName: selectedYear,
      });
      setNewClassName('');
      setSuccessMsg(`Classe "${res.data.name}" (${newClassCycle}) créée pour l'année ${selectedYear} !`);
      await loadClasses(selectedYear);
      await loadAccounting(selectedYear);
      setSelectedClassId(res.data.id);
    } catch {
      setError('Impossible de créer la classe.');
    }
  };

  const handleDeleteClass = async (cls: SchoolClass) => {
    if (!window.confirm(`Supprimer définitivement la classe "${cls.name}" et ses ${cls.students.length} élèves ?`)) return;
    setError('');
    setSuccessMsg('');
    try {
      await api.delete(`/academic/classes/${cls.id}`);
      setSuccessMsg(`Classe "${cls.name}" supprimée avec succès.`);
      setSelectedClassId('');
      await loadClasses(selectedYear);
      await loadAccounting(selectedYear);
    } catch {
      setError('Impossible de supprimer cette classe.');
    }
  };

  const handleResetClassCoefs = async () => {
    if (!currentClass) return;
    setError('');
    setSuccessMsg('');
    try {
      await api.post(`/academic/classes/${currentClass.id}/reset-coefs`);
      setSuccessMsg(`Tous les coefficients de la classe ${currentClass.name} ont été remis à 0 !`);
      await loadClasses(selectedYear);
    } catch {
      setGradesMap((prev) => {
        const next: Record<string, GradeRecord> = {};
        Object.keys(prev).forEach((k) => {
          next[k] = { ...prev[k], coefficient: 0 };
        });
        return next;
      });
      setSuccessMsg('Coefficients remis à 0.');
    }
  };

  const handleInscribeOrUpdateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (!selectedClassId) {
      setError('Veuillez choisir une classe.');
      return;
    }
    const finalMatricule = matricule.trim() || generateAutoMatricule(currentClass, classes, selectedYear);
    try {
      if (editingStudentId) {
        const res = await api.put(`/academic/students/${editingStudentId}`, {
          matricule: finalMatricule, lastName, firstName, birthDate, gender, isRepeating,
        });
        setSuccessMsg(`Informations de ${res.data.lastName} ${res.data.firstName} mises à jour !`);
        setEditingStudentId(null);
      } else {
        const res = await api.post('/academic/students', {
          matricule: finalMatricule, lastName, firstName, birthDate, gender, isRepeating, classId: selectedClassId,
        });
        setSuccessMsg(`Élève ${res.data.lastName} ${res.data.firstName} (${finalMatricule}) inscrit avec succès (${selectedYear}) !`);
        setSelectedStudentId(res.data.id);
      }
      setLastName('');
      setFirstName('');
      setIsRepeating(false);
      await loadClasses(selectedYear);
      await loadAccounting(selectedYear);
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) setError(err.response?.data?.message || "Erreur lors de l'enregistrement.");
    }
  };

  const startEditStudent = (st: Student) => {
    setEditingStudentId(st.id);
    setMatricule(st.matricule);
    setLastName(st.lastName);
    setFirstName(st.firstName);
    setBirthDate(st.birthDate ? st.birthDate.split('T')[0] : '2012-05-10');
    setGender(st.gender);
    setIsRepeating(st.isRepeating);
  };

  const handleDeleteStudent = async (st: Student) => {
    if (!window.confirm(`Voulez-vous vraiment supprimer l'élève ${st.lastName} ${st.firstName} ?`)) return;
    try {
      await api.delete(`/academic/students/${st.id}`);
      setSuccessMsg(`Élève ${st.lastName} ${st.firstName} supprimé.`);
      await loadClasses(selectedYear);
      await loadAccounting(selectedYear);
    } catch {
      setError('Action réservée au Fondateur ou au Directeur.');
    }
  };

  const handleSaveClassFees = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feeClassId) return;
    setError('');
    setSuccessMsg('');
    try {
      await api.put(`/accounting/classes/${feeClassId}/fees`, {
        cycle: feeCycle,
        inscriptionFee: Number(feeInscription) || 0,
        tuitionFee: Number(feeTuition) || 0,
      });
      setSuccessMsg('Tarifs et cycle de la classe enregistrés !');
      await loadClasses(selectedYear);
      await loadAccounting(selectedYear);
    } catch {
      setError('Veuillez vérifier la connexion au serveur.');
    }
  };

  // --- ENREGISTREMENT D'UNE RÉDUCTION (FAMILLE NOMBREUSE / INSCRIPTION RAPIDE) ---
  const handleApplyStudentDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!discStudentId || !discValue) return;
    setError('');
    setSuccessMsg('');

    const stInfo = allAccountingStudents.find((s) => s.id === discStudentId);
    if (!stInfo) return;

    const rawVal = Number(discValue);
    if (Number.isNaN(rawVal) || rawVal < 0) {
      setError('Veuillez saisir un montant ou pourcentage valide.');
      return;
    }

    const computedAmount =
      discMode === 'PERCENT'
        ? Math.round((stInfo.grossDue * Math.min(100, rawVal)) / 100)
        : Math.min(stInfo.grossDue, rawVal);

    const nextMap = { ...discountsMap };
    if (computedAmount === 0) {
      delete nextMap[discStudentId];
      persistDiscounts(nextMap);
      setSuccessMsg(`Réduction retirée pour ${stInfo.lastName} ${stInfo.firstName}.`);
    } else {
      nextMap[discStudentId] = {
        amount: computedAmount,
        reason: discReason,
        note: discNote.trim(),
      };
      persistDiscounts(nextMap);
      setSuccessMsg(
        `Réduction de ${computedAmount.toLocaleString()} FCFA (${discReason}) appliquée à ${stInfo.lastName} ${stInfo.firstName} !`
      );
    }

    try {
      await api.post('/accounting/discounts', {
        studentId: discStudentId,
        yearName: selectedYear,
        amount: computedAmount,
        reason: discReason,
        note: discNote.trim(),
      });
    } catch {
      // Sauvegardé localement par année scolaire
    }

    setDiscValue('');
    setDiscNote('');
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payStudentId || !payAmount) return;
    setError('');
    setSuccessMsg('');
    try {
      const res = await api.post('/accounting/payments', {
        studentId: payStudentId,
        yearName: selectedYear,
        amount: Number(payAmount),
        paymentType: payType,
        paymentMethod: payMethod,
        note: payNote,
      });
      const stInfo = allAccountingStudents.find((s) => s.id === payStudentId);
      const amountNum = Number(payAmount);
      const enrichedReceipt = {
        ...res.data,
        receiptNumber: res.data.receiptNumber || `REC-${Date.now().toString().slice(-6)}`,
        paidAt: res.data.paidAt || new Date().toISOString(),
        amount: amountNum,
        paymentType: payType,
        paymentMethod: payMethod,
        student: res.data.student || (stInfo ? {
          lastName: stInfo.lastName,
          firstName: stInfo.firstName,
          matricule: stInfo.matricule,
          class: { name: stInfo.className, cycle: stInfo.cycle },
        } : undefined),
        grossDue: stInfo ? stInfo.grossDue : amountNum,
        discountAmount: stInfo ? stInfo.discountAmount : 0,
        discountReason: stInfo ? stInfo.discountReason : '',
        totalDue: stInfo ? stInfo.due : amountNum,
        totalPaidAfter: stInfo ? stInfo.paid + amountNum : amountNum,
        remainingAfter: stInfo ? Math.max(0, stInfo.remaining - amountNum) : 0,
      };
      setPrintedReceipt(enrichedReceipt);
      setPayAmount('');
      setPayNote('');
      setSuccessMsg(`Versement de ${amountNum.toLocaleString()} FCFA enregistré !`);
      await loadAccounting(selectedYear);
    } catch {
      setError("Erreur lors de l'enregistrement du paiement.");
    }
  };

  const handleDownloadReceiptFile = (rec: any) => {
    const htmlContent = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <title>Recu_${rec.receiptNumber}</title>
  <style>
    body { font-family: Arial, sans-serif; padding: 30px; color: #000; }
    .box { max-width: 680px; margin: auto; border: 2px solid #000; padding: 20px; }
    .header { display: flex; justify-content: space-between; border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 15px; }
    .title { font-size: 16px; font-weight: bold; text-transform: uppercase; }
    .badge { border: 1px solid #000; padding: 6px 10px; font-weight: bold; background: #f1f5f9; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
    th, td { border: 1px solid #000; padding: 8px; text-align: left; }
    .right { text-align: right; }
    .footer { display: flex; justify-content: space-between; margin-top: 30px; font-size: 12px; }
  </style>
</head>
<body onload="window.print()">
  <div class="box">
    <div class="header">
      <div>
        <div style="font-size:11px;font-weight:bold;">REPUBLIQUE DU BENIN</div>
        <div class="title">COMPLEXE SCOLAIRE BILINGUE PHILADELPHIA</div>
        <div style="font-size:11px;">Sis à Golo-Lohoussa (Abomey-Calavi) — 09 BP : 238 Cotonou</div>
        <div style="font-size:11px;">Tél : 01 97 95 75 63 / 01 61 31 99 68 • philavin2@gmail.com</div>
      </div>
      <div class="badge">RECU N° ${rec.receiptNumber}<br/><span style="font-size:11px;">Année : ${selectedYear}</span></div>
    </div>
    <p><strong>Date :</strong> ${new Date(rec.paidAt || Date.now()).toLocaleDateString('fr-FR')}</p>
    <p><strong>Élève :</strong> ${rec.student?.lastName || ''} ${rec.student?.firstName || ''} &nbsp;|&nbsp; <strong>Matricule :</strong> ${rec.student?.matricule || ''}</p>
    <p><strong>Classe :</strong> ${rec.student?.class?.name || ''} &nbsp;|&nbsp; <strong>Mode de paiement :</strong> ${rec.paymentMethod}</p>
    <table>
      <thead>
        <tr><th>Désignation / Tranche</th><th class="right">Montant</th></tr>
      </thead>
      <tbody>
        <tr><td>${rec.paymentType}</td><td class="right"><strong>${Number(rec.amount).toLocaleString()} FCFA</strong></td></tr>
        ${rec.grossDue !== undefined ? `<tr><td>Tarif Normal (Inscription + Scolarité)</td><td class="right">${Number(rec.grossDue).toLocaleString()} FCFA</td></tr>` : ''}
        ${rec.discountAmount > 0 ? `<tr><td>Réduction Accordée (${rec.discountReason || 'Remise'})</td><td class="right">- ${Number(rec.discountAmount).toLocaleString()} FCFA</td></tr>` : ''}
        ${rec.totalDue !== undefined ? `<tr><td>Net à Payer sur l'année</td><td class="right">${Number(rec.totalDue).toLocaleString()} FCFA</td></tr>` : ''}
        ${rec.totalPaidAfter !== undefined ? `<tr><td>Total Cumulé Payé</td><td class="right">${Number(rec.totalPaidAfter).toLocaleString()} FCFA</td></tr>` : ''}
        ${rec.remainingAfter !== undefined ? `<tr><td><strong>Reste à Payer</strong></td><td class="right"><strong>${Number(rec.remainingAfter).toLocaleString()} FCFA</strong></td></tr>` : ''}
      </tbody>
    </table>
    <div class="footer">
      <div>Signature du Parent / Élève</div>
      <div><strong>La Comptabilité / Direction CSB PHILADELPHIA</strong></div>
    </div>
  </div>
</body>
</html>`;
    const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Recu_${rec.receiptNumber}_${rec.student?.lastName || 'Eleve'}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRecordExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expLabel || !expAmount) return;
    setError('');
    setSuccessMsg('');
    try {
      await api.post('/accounting/expenses', {
        yearName: selectedYear,
        label: expLabel,
        category: expCategory,
        amount: Number(expAmount),
        paymentMethod: expMethod,
        beneficiary: expBeneficiary,
        reference: expReference,
        expenseDate: expDate,
      });
      setExpLabel('');
      setExpAmount('');
      setExpBeneficiary('');
      setExpReference('');
      setSuccessMsg('Dépense enregistrée dans les Frais Généraux !');
      await loadAccounting(selectedYear);
    } catch {
      setError("Erreur lors de l'enregistrement de la dépense.");
    }
  };

  const handleDeleteExpense = async (id: string) => {
    if (!window.confirm('Supprimer cette dépense des Frais Généraux ?')) return;
    try {
      await api.delete(`/accounting/expenses/${id}`);
      setSuccessMsg('Dépense supprimée.');
      await loadAccounting(selectedYear);
    } catch {
      setError('Suppression non autorisée.');
    }
  };

  const handleCreateOrUpdateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    const cleanBaseName = staffName.replace(/^\[(PRIMAIRE|SECONDAIRE)\]\s*/i, '').trim();
    const formattedFullName =
      staffRole === 'TEACHER' ? `[${staffTeacherCycle}] ${cleanBaseName}` : cleanBaseName;

    try {
      if (editingStaffId) {
        const res = await api.put(`/academic/staff/${editingStaffId}`, {
          fullName: formattedFullName,
          email: staffEmail,
          password: staffPassword,
          role: staffRole,
          phone: staffPhone,
        });
        setSuccessMsg(`Coordonnées et accès de ${res.data.fullName} mis à jour !`);
        setEditingStaffId(null);
      } else {
        const res = await api.post('/academic/staff', {
          fullName: formattedFullName,
          email: staffEmail,
          password: staffPassword,
          role: staffRole,
          phone: staffPhone,
        });
        setSuccessMsg(`Compte créé pour ${res.data.fullName} (${res.data.email}) !`);
      }
      setStaffName('');
      setStaffEmail('');
      setStaffPassword('');
      setStaffPhone('');
      await loadStaff();
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) setError(err.response?.data?.message || 'Erreur lors de la sauvegarde.');
    }
  };

  const startEditStaff = (member: User) => {
    setEditingStaffId(member.id);
    const isPrim = /^\[PRIMAIRE\]/i.test(member.fullName);
    setStaffTeacherCycle(isPrim ? 'PRIMAIRE' : 'SECONDAIRE');
    setStaffName(member.fullName.replace(/^\[(PRIMAIRE|SECONDAIRE)\]\s*/i, ''));
    setStaffEmail(member.email);
    setStaffPassword('');
    setStaffRole(member.role === 'SUPER_ADMIN' ? 'ADMIN' : member.role);
    setStaffPhone(member.phone || '');
    setError('');
    setSuccessMsg('');
  };

  const openAssignClassesModal = (member: User) => {
    setAssigningTeacher(member);
    const existingIds = (member.subjectsTaught || []).map((st) => st.subjectId);
    setSelectedSubjectIds(existingIds);
  };

  const handleSaveTeacherAssignments = async () => {
    if (!assigningTeacher) return;
    setError('');
    setSuccessMsg('');
    try {
      await api.post(`/academic/staff/${assigningTeacher.id}/assignments`, {
        subjectIds: selectedSubjectIds,
      });
      setSuccessMsg(`Classes et matières enregistrées pour ${assigningTeacher.fullName} !`);
      setAssigningTeacher(null);
      await loadStaff();
    } catch {
      setError("Erreur lors de l'attribution des classes.");
    }
  };

  const handleDeleteStaff = async (member: User) => {
    if (!window.confirm(`Supprimer l'accès de ${member.fullName} ?`)) return;
    try {
      await api.delete(`/academic/staff/${member.id}`);
      setSuccessMsg(`Accès de ${member.fullName} supprimé.`);
      await loadStaff();
    } catch {
      setError('Impossible de supprimer ce compte.');
    }
  };

  const updateLocalGrade = (
    subjectId: string,
    field: 'coefficient' | 'interrogation' | 'devoir1' | 'devoir2' | 'appreciation',
    value: string
  ) => {
    setGradesMap((prev) => {
      const currentRow = prev[subjectId] || {
        subjectId,
        coefficient: 0,
        interrogation: 0,
        devoir1: 0,
        devoir2: 0,
        appreciation: '',
        status: 'DRAFT',
      };
      const updated = {
        ...currentRow,
        [field]:
          field === 'appreciation'
            ? value
            : field === 'coefficient'
            ? Math.max(0, parseFloat(value) || 0)
            : Math.min(20, Math.max(0, parseFloat(value) || 0)),
      };
      if (field === 'interrogation' || field === 'devoir1' || field === 'devoir2') {
        const moyDev = (updated.devoir1 + updated.devoir2) / 2;
        const moyTrim = Number(((updated.interrogation + 2 * moyDev) / 3).toFixed(2));
        updated.appreciation = getAutoSubjectAppreciation(moyTrim);
      }
      return { ...prev, [subjectId]: updated };
    });
  };

  const saveGradeRow = async (subjectId: string, lockAfterSave: boolean) => {
    if (!selectedStudentId) return;
    setError('');
    setSuccessMsg('');
    const row = gradesMap[subjectId];
    const moyDev = (row.devoir1 + row.devoir2) / 2;
    const moyTrim = Number(((row.interrogation + 2 * moyDev) / 3).toFixed(2));
    const finalAppreciation = row.appreciation.trim() || getAutoSubjectAppreciation(moyTrim);

    try {
      await api.post('/academic/grades/save', {
        studentId: selectedStudentId,
        subjectId,
        trimester,
        coefficient: row.coefficient,
        interrogation: row.interrogation,
        devoir1: row.devoir1,
        devoir2: row.devoir2,
        appreciation: finalAppreciation,
        lockAfterSave,
      });
      setSuccessMsg(lockAfterSave ? 'Note et coefficient enregistrés et VERROUILLÉS !' : 'Brouillon enregistré.');
      await loadClassAndStudentGrades(currentClass, selectedStudentId, trimester);
    } catch (err: unknown) {
      if (axios.isAxiosError
