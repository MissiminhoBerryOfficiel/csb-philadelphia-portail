import React, { useState, useEffect } from 'react';
import {
  LogOut,
  Users,
  BookOpen,
  FileText,
  Lock,
  Unlock,
  Mail,
  CheckCircle2,
  AlertCircle,
  Printer,
  UserPlus,
  PlusCircle,
  Save,
  Trash2,
  Edit3,
  ShieldCheck,
  GraduationCap,
  ArrowLeft,
  Wallet,
  Receipt,
  BarChart3,
  Calendar,
  Sliders,
  Download,
  RefreshCw,
  Clock,
  Percent,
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

interface StudentDiscountRecord {
  studentId: string;
  yearName: string;
  reason: string;
  amount: number;
  familyName?: string;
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
  forteMoy?: number;
  faibleMoy?: number;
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

// Détecte strictement les classes de la 2nde à la Terminale (aucun coefficient automatique)
const isSecondCycle2ndeToTle = (className?: string): boolean => {
  if (!className) return false;
  const normalized = className
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
  return /^(2nde|2de|seconde|1ere|1re|premiere|tle|t[a-z0-9]*|terminale)/i.test(normalized);
};

// Nettoie tout libellé "LV1 / LV2" pour laisser Anglais et Espagnol à leur place
const cleanSubjectDisplayName = (name: string, code?: string): string => {
  const c = (code || '').toUpperCase();
  if (c === 'LV1_ANG' || /^lv1/i.test(name.trim())) return 'Anglais';
  if (c === 'LV2_ESP' || /^lv2/i.test(name.trim())) return 'Espagnol';
  return name.replace(/\s*\(LV[12]\)/gi, '').trim();
};

const OFFICIAL_SUBJECT_ORDER = [
  'LECT_ORT',
  'COM_FR',
  'HIST_GEO',
  'ANG',
  'LV1_ANG',
  'ESP',
  'LV2_ESP',
  'MATH',
  'SVT',
  'PHILO',
  'PCT',
  'INFO',
  'ALL',
  'ECO',
  'EPS',
  'COND',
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

const prepareClassSubjects = <T extends { code?: string; name: string }>(list: T[]): T[] => {
  const cleaned = list.map((item) => ({
    ...item,
    name: cleanSubjectDisplayName(item.name, item.code),
  }));
  return sortSubjectsOfficial(cleaned);
};

const isOptionalOrLanguageSubject = (subj: { code?: string; name: string }): boolean => {
  const c = (subj.code || '').toUpperCase();
  const n = subj.name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return (
    ['ANG', 'LV1_ANG', 'ESP', 'LV2_ESP', 'ALL', 'INFO', 'ECO'].includes(c) ||
    /(anglais|espagnol|allemand|informatique|economie|option)/i.test(n)
  );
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

  const [accountingData, setAccountingData] = useState<AccountingOverview | null>(null);
  const [cycleFilter, setCycleFilter] = useState<'ALL' | 'PRIMAIRE' | 'SECONDAIRE'>('ALL');
  const [searchAccounting, setSearchAccounting] = useState('');
  const [payStudentId, setPayStudentId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payType, setPayType] = useState('SCOLARITE - 1ERE TRANCHE');
  const [payMethod, setPayMethod] = useState('ESPECES');
  const [payNote, setPayNote] = useState('');
  const [showPaymentConfirm, setShowPaymentConfirm] = useState(false);
  const [printedReceipt, setPrintedReceipt] = useState<any | null>(null);

  const [discountsMap, setDiscountsMap] = useState<Record<string, StudentDiscountRecord>>({});
  const [discStudentId, setDiscStudentId] = useState('');
  const [discReason, setDiscReason] = useState('FAMILLE NOMBREUSE (FRATRIE)');
  const [discFamilyName, setDiscFamilyName] = useState('');
  const [discAmount, setDiscAmount] = useState('');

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
        setError(
          "Accès suspendu : la date limite de saisie est dépassée ou la plateforme est fermée aux enseignants."
        );
        return;
      }
      setUser(parsed);
      if (parsed.role === 'TEACHER') setActiveTab('grades');
      else if (parsed.role === 'ACCOUNTANT') setActiveTab('frmInscription');
    }
  }, [teacherAccessCtrl]);

  const loadDiscounts = async (yr = selectedYear) => {
    let localMap: Record<string, StudentDiscountRecord> = {};
    try {
      const saved = localStorage.getItem(`csb_discounts_${yr}`);
      if (saved) localMap = JSON.parse(saved);
    } catch {
      localMap = {};
    }
    try {
      const res = await api.get(`/accounting/discounts/${encodeURIComponent(yr)}`);
      if (Array.isArray(res.data)) {
        res.data.forEach((d: StudentDiscountRecord) => {
          localMap[d.studentId] = d;
        });
      }
    } catch {
      // Fallback localStorage
    }
    setDiscountsMap(localMap);
  };

  const loadClasses = async (yr = selectedYear) => {
    try {
      const res = await api.get(`/academic/classes?year=${encodeURIComponent(yr)}`);
      const sortedClasses: SchoolClass[] = res.data.map((c: SchoolClass) => ({
        ...c,
        subjects: prepareClassSubjects(c.subjects || []),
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
          const targetStud =
            targetClass.students.find((s) => s.id === selectedStudentId) || targetClass.students[0];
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
      loadDiscounts(selectedYear);
      if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN') {
        loadStaff();
      }
    }
  }, [user, selectedYear]);

  const currentClass = classes.find((c) => c.id === selectedClassId);
  const currentStudent = currentClass?.students.find((s) => s.id === selectedStudentId);
  const is2ndeToTle = isSecondCycle2ndeToTle(currentClass?.name);

  useEffect(() => {
    if (!editingStudentId && currentClass) {
      setMatricule(generateAutoMatricule(currentClass, classes, selectedYear));
    }
  }, [selectedClassId, selectedYear, classes, editingStudentId]);

  const loadClassAndStudentGrades = async (
    cls: SchoolClass | undefined,
    studId: string,
    trim: 'T1' | 'T2' | 'T3'
  ) => {
    if (!cls || !studId) return;
    const classSubjects = prepareClassSubjects(cls.subjects || []);
    const noAutoCoef = isSecondCycle2ndeToTle(cls.name);

    try {
      const perStudentResults = await Promise.all(
        cls.students.map(async (st) => {
          const r = await api.get(`/academic/grades/${st.id}/${trim}`);
          const sMap: Record<string, GradeRecord> = {};
          classSubjects.forEach((subj) => {
            const found = r.data.find((g: any) => g.subjectId === subj.id);
            const fallbackCoef = noAutoCoef ? 0 : Number(subj.coefficient ?? 0);

            sMap[subj.id] = found
              ? {
                  id: found.id,
                  studentId: st.id,
                  subjectId: subj.id,
                  coefficient:
                    found.coefficient !== null && found.coefficient !== undefined
                      ? Number(found.coefficient)
                      : fallbackCoef,
                  interrogation: Number(found.interrogation ?? 0),
                  devoir1: Number(found.devoir1 ?? 0),
                  devoir2: Number(found.devoir2 ?? 0),
                  appreciation: found.appreciation ?? '',
                  status: found.status || 'DRAFT',
                }
              : {
                  studentId: st.id,
                  subjectId: subj.id,
                  coefficient: fallbackCoef,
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
      const response = await api.post('/auth/login', {
        email: email.trim().toLowerCase(),
        password,
      });
      const { token, user: loggedUser } = response.data;

      if (loggedUser.role === 'TEACHER' && isTeacherAccessBlocked(teacherAccessCtrl)) {
        setError(
          'Accès refusé : la plateforme est actuellement fermée aux enseignants ou la date limite est dépassée.'
        );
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

  const handleSaveStudentDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!discStudentId) return;
    setError('');
    setSuccessMsg('');
    const amountNum = Math.max(0, Number(discAmount) || 0);
    const updatedMap = { ...discountsMap };
    if (amountNum === 0) {
      delete updatedMap[discStudentId];
    } else {
      updatedMap[discStudentId] = {
        studentId: discStudentId,
        yearName: selectedYear,
        reason: discReason,
        amount: amountNum,
        familyName: discFamilyName.trim(),
      };
    }
    setDiscountsMap(updatedMap);
    localStorage.setItem(`csb_discounts_${selectedYear}`, JSON.stringify(updatedMap));

    try {
      await api.post('/accounting/discounts', {
        studentId: discStudentId,
        yearName: selectedYear,
        reason: discReason,
        amount: amountNum,
        familyName: discFamilyName.trim(),
      });
    } catch {
      // Fallback localStorage
    }
    setDiscAmount('');
    setDiscFamilyName('');
    setSuccessMsg(
      amountNum === 0
        ? 'Réduction retirée pour cet élève.'
        : `Réduction de ${amountNum.toLocaleString()} FCFA (${discReason}) appliquée et prise en compte dans les statistiques !`
    );
  };

  const fetchParentBulletin = async (mat: string, trim: 'T1' | 'T2' | 'T3') => {
    if (!mat.trim()) return;
    setError('');
    setParentLoading(true);
    try {
      const res = await api.get(`/report-cards/public/${encodeURIComponent(mat.trim())}?trimester=${trim}`);
      const filteredRows = prepareClassSubjects(res.data.rows || []);
      const tCoef = filteredRows.reduce((acc: number, r: any) => acc + (Number(r.coefficient) || 0), 0);
      const tMoyCoef = Number(
        filteredRows.reduce((acc: number, r: any) => acc + (Number(r.moyCoef) || 0), 0).toFixed(2)
      );
      const moyTrim = tCoef > 0 ? Number((tMoyCoef / tCoef).toFixed(2)) : res.data.moyenneTrimestrielle;
      setParentBulletin({
        ...res.data,
        rows: filteredRows,
        totalCoef: tCoef,
        totalMoyCoef: tMoyCoef,
        moyenneTrimestrielle: moyTrim,
      });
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
    if (!window.confirm(`Supprimer définitivement la classe "${cls.name}" et ses ${cls.students.length} élèves ?`))
      return;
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
      await loadClassAndStudentGrades(currentClass, selectedStudentId, trimester);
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
          matricule: finalMatricule,
          lastName,
          firstName,
          birthDate,
          gender,
          isRepeating,
        });
        setSuccessMsg(`Informations de ${res.data.lastName} ${res.data.firstName} mises à jour !`);
        setEditingStudentId(null);
      } else {
        const res = await api.post('/academic/students', {
          matricule: finalMatricule,
          lastName,
          firstName,
          birthDate,
          gender,
          isRepeating,
          classId: selectedClassId,
        });
        setSuccessMsg(
          `Élève ${res.data.lastName} ${res.data.firstName} (${finalMatricule}) inscrit avec succès (${selectedYear}) !`
        );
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

  const handleRequestPaymentConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payStudentId || !payAmount) return;
    setError('');
    setShowPaymentConfirm(true);
  };

  const executeConfirmedPayment = async () => {
    if (!payStudentId || !payAmount) return;
    setShowPaymentConfirm(false);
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
      const disc = discountsMap[payStudentId]?.amount || 0;
      const enrichedReceipt = {
        ...res.data,
        receiptNumber: res.data.receiptNumber || `REC-${Date.now().toString().slice(-6)}`,
        paidAt: res.data.paidAt || new Date().toISOString(),
        amount: amountNum,
        paymentType: payType,
        paymentMethod: payMethod,
        discountAmount: disc,
        discountReason: discountsMap[payStudentId]?.reason || '',
        student:
          res.data.student ||
          (stInfo
            ? {
                lastName: stInfo.lastName,
                firstName: stInfo.firstName,
                matricule: stInfo.matricule,
                class: { name: stInfo.className },
              }
            : undefined),
      };
      setPrintedReceipt(enrichedReceipt);
      setPayAmount('');
      setPayNote('');
      setSuccessMsg(`Paiement enregistré — Reçu N° ${enrichedReceipt.receiptNumber} généré.`);
      await loadClasses(selectedYear);
      await loadAccounting(selectedYear);
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) setError(err.response?.data?.message || 'Erreur lors du paiement.');
    }
  };

  const handleDownloadReceiptFile = (rec: any) => {
    const dateStr = new Date(rec.paidAt || Date.now()).toLocaleDateString('fr-FR');
    const content = `============================================================
COMPLEXE SCOLAIRE BILINGUE PHILADELPHIA (CSB PHILADELPHIA)
Golo-Lohoussa (Abomey-Calavi) — 09 BP : 238 Cotonou
Tél : 01 97 95 75 63 / 01 61 31 99 68 • philavin2@gmail.com
============================================================
COUPON 1/2 — SOUCHE ÉCOLE / COMPTABILITÉ
REÇU N° : ${rec.receiptNumber}   |   DATE : ${dateStr}   |   ANNÉE : ${selectedYear}
Élève   : ${(rec.student?.lastName || '').toUpperCase()} ${rec.student?.firstName || ''}
Matricule: ${rec.student?.matricule || ''}   |   Classe : ${rec.student?.class?.name || ''}
Libellé : ${rec.paymentType}   |   Mode : ${rec.paymentMethod}
Montant encaissé : ${Number(rec.amount).toLocaleString()} FCFA
${rec.discountAmount > 0 ? `Réduction (${rec.discountReason}) : -${Number(rec.discountAmount).toLocaleString()} FCFA\n` : ''}${rec.remainingAfter !== undefined ? `Reste à payer : ${Number(rec.remainingAfter).toLocaleString()} FCFA\n` : ''}------------------------------------------------------------
COUPON 2/2 — COUPON PARENT / ÉLÈVE
REÇU N° : ${rec.receiptNumber}   |   DATE : ${dateStr}   |   ANNÉE : ${selectedYear}
Élève   : ${(rec.student?.lastName || '').toUpperCase()} ${rec.student?.firstName || ''}
Matricule: ${rec.student?.matricule || ''}   |   Classe : ${rec.student?.class?.name || ''}
Libellé : ${rec.paymentType}   |   Mode : ${rec.paymentMethod}
Montant encaissé : ${Number(rec.amount).toLocaleString()} FCFA
${rec.discountAmount > 0 ? `Réduction (${rec.discountReason}) : -${Number(rec.discountAmount).toLocaleString()} FCFA\n` : ''}${rec.remainingAfter !== undefined ? `Reste à payer : ${Number(rec.remainingAfter).toLocaleString()} FCFA\n` : ''}============================================================
`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Recu_2Coupons_${rec.receiptNumber}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRecordExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    try {
      await api.post('/accounting/expenses', {
        label: expLabel,
        category: expCategory,
        amount: Number(expAmount),
        paymentMethod: expMethod,
        beneficiary: expBeneficiary,
        reference: expReference,
        expenseDate: expDate,
        yearName: selectedYear,
      });
      setExpLabel('');
      setExpAmount('');
      setExpBeneficiary('');
      setExpReference('');
      setSuccessMsg('Frais général enregistré avec succès !');
      await loadAccounting(selectedYear);
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) setError(err.response?.data?.message || 'Erreur lors de la dépense.');
    }
  };

  const handleDeleteExpense = async (id: string) => {
    if (!window.confirm('Supprimer cette dépense ?')) return;
    try {
      await api.delete(`/accounting/expenses/${id}`);
      setSuccessMsg('Dépense supprimée.');
      await loadAccounting(selectedYear);
    } catch {
      setError('Suppression réservée à la Direction.');
    }
  };

  const handleCreateOrUpdateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    try {
      const formattedName =
        staffRole === 'TEACHER' && staffTeacherCycle === 'PRIMAIRE' && !/^\[PRIMAIRE\]/i.test(staffName)
          ? `[PRIMAIRE] ${staffName.trim()}`
          : staffName.trim();

      if (editingStaffId) {
        const res = await api.put(`/academic/staff/${editingStaffId}`, {
          fullName: formattedName,
          email: staffEmail,
          password: staffPassword || undefined,
          role: staffRole,
          phone: staffPhone,
        });
        setSuccessMsg(`Coordonnées et accès de ${res.data.fullName} mis à jour !`);
        setEditingStaffId(null);
      } else {
        const res = await api.post('/academic/staff', {
          fullName: formattedName,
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
    const isPrim =
      /^\[PRIMAIRE\]/i.test(member.fullName) ||
      (member.subjectsTaught || []).some((st) => st.subject?.class?.cycle === 'PRIMAIRE');
    setStaffTeacherCycle(isPrim ? 'PRIMAIRE' : 'SECONDAIRE');
    setStaffName(member.fullName.replace(/^\[PRIMAIRE\]\s*/i, ''));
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
      await loadClasses(selectedYear);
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

      const nextVal =
        field === 'appreciation'
          ? value
          : field === 'coefficient'
          ? value === ''
            ? 0
            : Math.max(0, parseFloat(value) || 0)
          : Math.min(20, Math.max(0, parseFloat(value) || 0));

      const updated: GradeRecord = {
        ...currentRow,
        [field]: nextVal,
      };

      if (field === 'interrogation' || field === 'devoir1' || field === 'devoir2') {
        const moyDev = (updated.devoir1 + updated.devoir2) / 2;
        const moyTrim = Number(((updated.interrogation + 2 * moyDev) / 3).toFixed(2));
        if (!currentRow.appreciation.trim()) {
          updated.appreciation = getAutoSubjectAppreciation(moyTrim);
        }
      }

      return { ...prev, [subjectId]: updated };
    });
  };

  const saveGradeRow = async (subjectId: string, lockAfterSave: boolean, overrideCoef?: number) => {
    if (!selectedStudentId) return;
    setError('');
    setSuccessMsg('');
    const row = gradesMap[subjectId] || {
      subjectId,
      coefficient: 0,
      interrogation: 0,
      devoir1: 0,
      devoir2: 0,
      appreciation: '',
      status: 'DRAFT',
    };

    const coefToSave = overrideCoef !== undefined ? Number(overrideCoef) || 0 : Number(row.coefficient) || 0;
    const moyDev = (row.devoir1 + row.devoir2) / 2;
    const moyTrim = Number(((row.interrogation + 2 * moyDev) / 3).toFixed(2));
    const finalAppreciation = row.appreciation.trim() || getAutoSubjectAppreciation(moyTrim);

    try {
      await api.post('/academic/grades/save', {
        studentId: selectedStudentId,
        subjectId,
        trimester,
        coefficient: coefToSave,
        interrogation: row.interrogation,
        devoir1: row.devoir1,
        devoir2: row.devoir2,
        appreciation: finalAppreciation,
        lockAfterSave,
      });

      const nextStatus = lockAfterSave ? 'LOCKED' : row.status;
      setGradesMap((prev) => ({
        ...prev,
        [subjectId]: {
          ...row,
          coefficient: coefToSave,
          appreciation: finalAppreciation,
          status: nextStatus,
        },
      }));

      setClassAllGrades((prev) => ({
        ...prev,
        [selectedStudentId]: {
          ...(prev[selectedStudentId] || {}),
          [subjectId]: {
            ...row,
            coefficient: coefToSave,
            appreciation: finalAppreciation,
            status: nextStatus,
          },
        },
      }));

      setSuccessMsg(
        lockAfterSave
          ? `Note et coefficient (${coefToSave}) enregistrés et VERROUILLÉS !`
          : `Coefficient (${coefToSave}) enregistré !`
      );
      await loadClasses(selectedYear);
      await loadClassAndStudentGrades(currentClass, selectedStudentId, trimester);
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) setError(err.response?.data?.message || 'Modification interdite.');
    }
  };

  const unlockGradeRow = async (gradeId?: string) => {
    if (!gradeId) return;
    try {
      await api.post(`/academic/grades/unlock/${gradeId}`);
      setSuccessMsg('Note déverrouillée par la Direction.');
      if (selectedStudentId && currentClass) {
        await loadClassAndStudentGrades(currentClass, selectedStudentId, trimester);
      }
    } catch {
      setError('Action réservée à la Direction.');
    }
  };

  const renderOfficialBulletinSheet = (params: {
    studentLastName: string;
    studentFirstName: string;
    studentMatricule: string;
    isRepeatingStudent?: boolean;
    className: string;
    classSize: number;
    trim: 'T1' | 'T2' | 'T3';
    rows: {
      name: string;
      coefficient: number;
      interrogation: number;
      devoir1: number;
      devoir2: number;
      moyTrim: number;
      moyCoef: number;
      rang: string;
      appreciation: string;
    }[];
    tCoef: number;
    tMoyCoef: number;
    moyTrimestrielle: number;
    rangGen: string;
    forteMoy: string;
    faibleMoy: string;
    moyT1?: string;
    moyT2?: string;
    moyAnn?: number;
    rangAnn?: string;
    forteMoyAnn?: string;
    faibleMoyAnn?: string;
    chefAppreciation?: string;
  }) => {
    const trimLabel =
      params.trim === 'T1' ? '1er TRIMESTRE' : params.trim === 'T2' ? '2ème TRIMESTRE' : '3ème TRIMESTRE';
    const autoChefApp =
      params.chefAppreciation && params.chefAppreciation.trim() !== ''
        ? params.chefAppreciation.trim()
        : getAutoPrincipalAppreciation(params.moyTrimestrielle);

    return (
      <div className="bg-white text-black p-5 md:p-7 max-w-[210mm] mx-auto border border-slate-400 shadow-sm font-sans text-[11px] leading-tight print:shadow-none print:border-0 print:p-2">
        <div className="flex items-start justify-between gap-3 border-b-2 border-black pb-2.5">
          <div className="flex items-center gap-3">
            <img src="/logo-csb.png" alt="Logo CSB" className="w-14 h-14 object-contain shrink-0" />
            <div>
              <p className="text-[9.5px] font-bold uppercase tracking-wide">
                MINISTÈRE DES ENSEIGNEMENTS SECONDAIRE, TECHNIQUE ET DE LA FORMATION PROFESSIONNELLE
              </p>
              <h2 className="text-sm md:text-[15px] font-extrabold uppercase tracking-tight mt-0.5">
                COMPLEXE SCOLAIRE BILINGUE PHILADELPHIA
              </h2>
              <p className="text-[9.5px] text-slate-700">
                Sis à Golo-Lohoussa (Abomey-Calavi) — 09 BP : 238 Cotonou • Tél : 01 97 95 75 63 / 01 61 31 99 68
              </p>
            </div>
          </div>
          <div className="text-right shrink-0 border border-black px-2.5 py-1.5 bg-slate-50">
            <p className="text-[9px] font-bold uppercase">ANNÉE SCOLAIRE</p>
            <p className="text-xs font-extrabold">{selectedYear}</p>
            <p className="text-[9.5px] font-bold mt-0.5">{trimLabel}</p>
          </div>
        </div>

        <div className="text-center my-2.5">
          <span className="inline-block border-2 border-black px-4 py-1 font-extrabold text-xs uppercase tracking-wider bg-slate-100">
            BULLETIN DE NOTES — {trimLabel}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-1 border border-black p-2.5 mb-3 text-[10.5px] bg-slate-50/50">
          <div>
            <span className="font-bold">Nom et Prénoms :</span>{' '}
            <strong className="uppercase">{params.studentLastName}</strong> {params.studentFirstName}
          </div>
          <div>
            <span className="font-bold">Matricule :</span>{' '}
            <strong className="font-mono">{params.studentMatricule}</strong>
          </div>
          <div>
            <span className="font-bold">Classe :</span> <strong>{params.className}</strong>
          </div>
          <div>
            <span className="font-bold">Effectif :</span> <strong>{params.classSize}</strong> •{' '}
            <span className="font-bold">Redoublant :</span>{' '}
            <strong>{params.isRepeatingStudent ? 'Oui' : 'Non'}</strong>
          </div>
        </div>

        <table className="w-full border-collapse border border-black text-[10px]">
          <thead>
            <tr className="bg-slate-200 text-black uppercase">
              <th className="border border-black px-1.5 py-1.5 text-left">Matières</th>
              <th className="border border-black px-1 py-1.5 text-center w-10">Coef</th>
              <th className="border border-black px-1 py-1.5 text-center w-12">Interro</th>
              <th className="border border-black px-1 py-1.5 text-center w-11">Dev 1</th>
              <th className="border border-black px-1 py-1.5 text-center w-11">Dev 2</th>
              <th className="border border-black px-1 py-1.5 text-center w-12">Moy. Trim</th>
              <th className="border border-black px-1 py-1.5 text-center w-13">Moy × Coef</th>
              <th className="border border-black px-1 py-1.5 text-center w-11">Rang</th>
              <th className="border border-black px-1.5 py-1.5 text-left">Appréciations</th>
            </tr>
          </thead>
          <tbody>
            {params.rows.map((r, idx) => (
              <tr key={idx} className={idx % 2 === 1 ? 'bg-slate-50/60' : ''}>
                <td className="border border-black px-1.5 py-1 font-semibold">{r.name}</td>
                <td className="border border-black px-1 py-1 text-center font-bold">{r.coefficient}</td>
                <td className="border border-black px-1 py-1 text-center">{r.interrogation}</td>
                <td className="border border-black px-1 py-1 text-center">{r.devoir1}</td>
                <td className="border border-black px-1 py-1 text-center">{r.devoir2}</td>
                <td className="border border-black px-1 py-1 text-center font-bold">{r.moyTrim.toFixed(2)}</td>
                <td className="border border-black px-1 py-1 text-center font-bold">{r.moyCoef.toFixed(2)}</td>
                <td className="border border-black px-1 py-1 text-center font-bold">{r.rang}</td>
                <td className="border border-black px-1.5 py-1 italic">{r.appreciation}</td>
              </tr>
            ))}
            <tr className="bg-slate-200 font-extrabold">
              <td className="border border-black px-1.5 py-1.5 uppercase">TOTAUX</td>
              <td className="border border-black px-1 py-1.5 text-center">{params.tCoef}</td>
              <td colSpan={4} className="border border-black px-1.5 py-1.5 text-right uppercase">
                Total Moyenne × Coef :
              </td>
              <td className="border border-black px-1 py-1.5 text-center">{params.tMoyCoef.toFixed(2)}</td>
              <td colSpan={2} className="border border-black px-1.5 py-1.5" />
            </tr>
          </tbody>
        </table>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
          <div className="border border-black p-2.5 bg-slate-50 space-y-1 text-[10.5px]">
            <p className="font-extrabold uppercase underline mb-1">Résultats Trimestriels ({trimLabel})</p>
            <div className="flex justify-between">
              <span>Moyenne Trimestrielle :</span>
              <strong className="text-xs">{params.moyTrimestrielle.toFixed(2)} / 20</strong>
            </div>
            <div className="flex justify-between">
              <span>Rang Trimestriel :</span>
              <strong className="text-xs">{params.rangGen}</strong>
            </div>
            <div className="flex justify-between">
              <span>Plus forte moyenne de la classe :</span>
              <strong>{params.forteMoy} / 20</strong>
            </div>
            <div className="flex justify-between">
              <span>Plus faible moyenne de la classe :</span>
              <strong>{params.faibleMoy} / 20</strong>
            </div>
          </div>

          <div className="border border-black p-2.5 bg-slate-50 space-y-1 text-[10.5px]">
            <p className="font-extrabold uppercase underline mb-1">Bilan Annuel</p>
            {params.trim === 'T3' ? (
              <>
                <div className="flex justify-between">
                  <span>
                    Moy. 1er Trim : <strong>{params.moyT1 || '-'}</strong>
                  </span>
                  <span>
                    Moy. 2ème Trim : <strong>{params.moyT2 || '-'}</strong>
                  </span>
                  <span>
                    Moy. 3ème Trim : <strong>{params.moyTrimestrielle.toFixed(2)}</strong>
                  </span>
                </div>
                <div className="flex justify-between pt-0.5">
                  <span>Moyenne Annuelle :</span>
                  <strong>{params.moyAnn !== undefined ? `${params.moyAnn.toFixed(2)} / 20` : '-'}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Rang Annuel :</span>
                  <strong>{params.rangAnn || '-'}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Forte / Faible moy. annuelle :</span>
                  <strong>
                    {params.forteMoyAnn || '-'} / {params.faibleMoyAnn || '-'}
                  </strong>
                </div>
              </>
            ) : (
              <p className="text-slate-600 italic pt-2">
                Le récapitulatif annuel complet est renseigné au 3ème Trimestre.
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-12 border border-black mt-3 text-[10px]">
          <div className="col-span-7 border-r border-black p-2">
            <p className="font-extrabold uppercase underline mb-1.5">Décision du Conseil de Classe</p>
            <div className="grid grid-cols-2 gap-y-1.5 gap-x-2">
              {[
                { key: 'tableauHonneur', label: "Tableau d'honneur" },
                { key: 'encouragements', label: 'Encouragements' },
                { key: 'felicitation', label: 'Félicitation' },
                { key: 'blame', label: 'Blâme' },
                { key: 'exclu', label: 'Exclu' },
              ].map((item) => {
                const checked = councilDecisions[item.key as keyof typeof councilDecisions];
                return (
                  <div key={item.key} className="flex items-center justify-between pr-2">
                    <span>{item.label}</span>
                    <span className="inline-flex items-center justify-center w-4 h-4 border border-black font-extrabold text-[10px]">
                      {checked ? 'X' : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="col-span-5 p-2 flex flex-col justify-between">
            <p className="font-extrabold text-center underline">Appréciation du Chef d&apos;Établissement</p>
            <p className="text-center italic my-2 min-h-[48px] flex items-center justify-center font-semibold">
              {autoChefApp}
            </p>
            <p className="text-right text-[9.5px] font-semibold">Signature &amp; Cachet</p>
          </div>
        </div>
      </div>
    );
  };

  const renderSingleCouponPreview = (rec: any, couponLabel: string) => (
    <div className="bg-white p-4 border-2 border-black text-black font-sans text-xs space-y-2.5">
      <div className="flex justify-between items-start border-b-2 border-black pb-2">
        <div>
          <p className="text-[9.5px] font-bold uppercase">RÉPUBLIQUE DU BÉNIN</p>
          <p className="font-extrabold text-sm uppercase">COMPLEXE SCOLAIRE BILINGUE PHILADELPHIA</p>
          <p className="text-[10px]">
            Golo-Lohoussa (Abomey-Calavi) — 09 BP : 238 Cotonou • Tél : 01 97 95 75 63 / 01 61 31 99 68
          </p>
        </div>
        <div className="text-right">
          <span className="border border-black px-2 py-0.5 font-mono font-extrabold bg-slate-100 inline-block">
            REÇU N° {rec.receiptNumber}
          </span>
          <span className="text-[9.5px] font-extrabold text-[#0f294a] block mt-0.5">{couponLabel}</span>
          <span className="text-[9.5px] text-slate-600 block">
            Année : {selectedYear} • Date : {new Date(rec.paidAt || Date.now()).toLocaleDateString('fr-FR')}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap justify-between gap-2 text-[11px]">
        <span>
          Élève :{' '}
          <strong className="uppercase">
            {rec.student?.lastName} {rec.student?.firstName}
          </strong>
        </span>
        <span>
          Matricule : <strong>{rec.student?.matricule}</strong>
        </span>
        <span>
          Classe : <strong>{rec.student?.class?.name}</strong>
        </span>
        <span>
          Mode : <strong>{rec.paymentMethod}</strong>
        </span>
      </div>

      <table className="w-full border-collapse border border-black text-[11px]">
        <thead>
          <tr className="bg-slate-100">
            <th className="border border-black px-2 py-1 text-left">Libellé / Tranche</th>
            <th className="border border-black px-2 py-1 text-right">Montant</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="border border-black px-2 py-1 font-bold">{rec.paymentType}</td>
            <td className="border border-black px-2 py-1 text-right font-extrabold text-xs">
              {Number(rec.amount).toLocaleString()} FCFA
            </td>
          </tr>
          {rec.discountAmount > 0 && (
            <tr className="bg-amber-50">
              <td className="border border-black px-2 py-1 font-semibold text-amber-900">
                Réduction ({rec.discountReason})
              </td>
              <td className="border border-black px-2 py-1 text-right font-bold text-amber-900">
                - {Number(rec.discountAmount).toLocaleString()} FCFA
              </td>
            </tr>
          )}
          {rec.remainingAfter !== undefined && (
            <tr>
              <td className="border border-black px-2 py-1">Reste à payer sur l&apos;année</td>
              <td className="border border-black px-2 py-1 text-right font-bold">
                {Number(rec.remainingAfter).toLocaleString()} FCFA
              </td>
            </tr>
          )}
        </tbody>
      </table>

      <div className="flex justify-between pt-2 text-[10.5px]">
        <span>Signature Parent / Élève</span>
        <strong>La Comptabilité / Direction CSB PHILADELPHIA</strong>
      </div>
    </div>
  );

  if (!user) {
    if (portalMode === 'parent' && parentBulletin) {
      const pRows = parentBulletin.rows.map((r) => ({
        name: cleanSubjectDisplayName(r.name, r.code),
        coefficient: Number(r.coefficient) || 0,
        interrogation: Number(r.interrogation) || 0,
        devoir1: Number(r.devoir1) || 0,
        devoir2: Number(r.devoir2) || 0,
        moyTrim: Number(r.moyTrim) || 0,
        moyCoef: Number(r.moyCoef) || 0,
        rang: r.rang || '-',
        appreciation: r.appreciation || getAutoSubjectAppreciation(Number(r.moyTrim) || 0),
      }));

      return (
        <div className="min-h-screen bg-slate-100 p-4 md:p-6">
          <div className="max-w-4xl mx-auto mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
            <button
              onClick={() => {
                setParentBulletin(null);
                setError('');
              }}
              className="inline-flex items-center gap-2 bg-white border border-slate-300 hover:bg-slate-50 text-[#0f294a] text-sm font-bold px-4 py-2 rounded-lg cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" /> Changer de matricule
            </button>
            <div className="flex items-center gap-2">
              <select
                value={parentTrimester}
                onChange={(e) => {
                  const trim = e.target.value as 'T1' | 'T2' | 'T3';
                  setParentTrimester(trim);
                  fetchParentBulletin(parentBulletin.student.matricule, trim);
                }}
                className="border border-slate-300 bg-white rounded-lg px-3 py-2 text-sm font-bold text-[#0f294a]"
              >
                <option value="T1">1er TRIMESTRE</option>
                <option value="T2">2ème TRIMESTRE</option>
                <option value="T3">3ème TRIMESTRE</option>
              </select>
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 bg-[#0f294a] hover:bg-[#183d6d] text-white text-sm font-bold px-4 py-2 rounded-lg cursor-pointer"
              >
                <Printer className="w-4 h-4 text-amber-400" /> Imprimer / PDF
              </button>
            </div>
          </div>

          {renderOfficialBulletinSheet({
            studentLastName: parentBulletin.student.lastName,
            studentFirstName: parentBulletin.student.firstName,
            studentMatricule: parentBulletin.student.matricule,
            isRepeatingStudent: parentBulletin.student.isRepeating,
            className: parentBulletin.student.className,
            classSize: parentBulletin.student.classSize,
            trim: parentBulletin.trimester,
            rows: pRows,
            tCoef: parentBulletin.totalCoef,
            tMoyCoef: parentBulletin.totalMoyCoef,
            moyTrimestrielle: parentBulletin.moyenneTrimestrielle,
            rangGen: parentBulletin.rangGeneral || '-',
            forteMoy: parentBulletin.forteMoyenne !== undefined ? parentBulletin.forteMoyenne.toFixed(2) : '0.00',
            faibleMoy: parentBulletin.faibleMoyenne !== undefined ? parentBulletin.faibleMoyenne.toFixed(2) : '0.00',
            moyT1: parentBulletin.moyT1 !== undefined ? String(parentBulletin.moyT1) : undefined,
            moyT2: parentBulletin.moyT2 !== undefined ? String(parentBulletin.moyT2) : undefined,
            moyAnn: parentBulletin.moyAnnuelle,
            rangAnn: parentBulletin.rangAnnuel,
            forteMoyAnn:
              parentBulletin.forteMoyAnnuelle !== undefined ? String(parentBulletin.forteMoyAnnuelle) : undefined,
            faibleMoyAnn:
              parentBulletin.faibleMoyAnnuelle !== undefined ? String(parentBulletin.faibleMoyAnnuelle) : undefined,
          })}
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-slate-100 flex flex-col justify-center items-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-xl overflow-hidden border border-slate-200">
          <div className="bg-[#0f294a] text-white p-6 text-center border-b-4 border-amber-500">
            <img
              src="/logo-csb.png"
              alt="Logo CSB"
              className="w-20 h-20 object-contain mx-auto mb-3 bg-white rounded-full p-1.5 shadow"
            />
            <p className="text-[11px] tracking-widest text-amber-300 font-semibold">REPUBLIQUE DU BENIN</p>
            <h1 className="text-lg font-extrabold uppercase mt-0.5">
              COMPLEXE SCOLAIRE BILINGUE PHILADELPHIA
            </h1>
            <p className="text-xs text-slate-300 mt-1">
              Sis à Golo-Lohoussa (Abomey-Calavi) — 09 BP : 238 Cotonou
            </p>
            <p className="text-xs text-amber-400 font-medium mt-0.5">
              Tél : 01 97 95 75 63 / 01 61 31 99 68 • philavin2@gmail.com
            </p>
          </div>

          <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setPortalMode('staff');
                setError('');
              }}
              className={`py-3 px-2 flex items-center justify-center gap-1.5 cursor-pointer ${
                portalMode === 'staff' ? 'bg-white text-[#0f294a] border-b-2 border-[#0f294a]' : 'text-slate-500'
              }`}
            >
              <Lock className="w-3.5 h-3.5" /> Espace Personnel
            </button>
            <button
              type="button"
              onClick={() => {
                setPortalMode('parent');
                setError('');
              }}
              className={`py-3 px-2 flex items-center justify-center gap-1.5 cursor-pointer ${
                portalMode === 'parent' ? 'bg-white text-[#0f294a] border-b-2 border-amber-500' : 'text-slate-500'
              }`}
            >
              <GraduationCap className="w-4 h-4 text-amber-600" /> Espace Parents
            </button>
          </div>

          {portalMode === 'staff' ? (
            <form onSubmit={handleLogin} className="p-6 space-y-4">
              {error && (
                <div className="bg-red-50 border-l-4 border-red-600 p-3 rounded text-sm text-red-700">{error}</div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Email de connexion</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Mot de passe</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#0f294a] hover:bg-[#183d6d] text-white font-bold py-2.5 px-4 rounded-lg cursor-pointer"
              >
                {loading ? 'Connexion...' : 'Se connecter'}
              </button>
            </form>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                fetchParentBulletin(parentMatricule, parentTrimester);
              }}
              className="p-6 space-y-4"
            >
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900">
                Saisissez le <strong>numéro matricule</strong> de votre enfant pour consulter et imprimer son bulletin
                officiel.
              </div>
              {error && (
                <div className="bg-red-50 border-l-4 border-red-600 p-3 rounded text-sm text-red-700">{error}</div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Numéro Matricule *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: PHIL26S-6e-001"
                  value={parentMatricule}
                  onChange={(e) => setParentMatricule(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm uppercase font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Trimestre</label>
                <select
                  value={parentTrimester}
                  onChange={(e) => setParentTrimester(e.target.value as 'T1' | 'T2' | 'T3')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-semibold text-[#0f294a]"
                >
                  <option value="T1">1er TRIMESTRE</option>
                  <option value="T2">2ème TRIMESTRE</option>
                  <option value="T3">3ème TRIMESTRE</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={parentLoading}
                className="w-full bg-amber-500 hover:bg-amber-600 text-[#0f294a] font-extrabold py-2.5 px-4 rounded-lg cursor-pointer"
              >
                {parentLoading ? 'Recherche...' : 'Consulter le bulletin'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const subjects = prepareClassSubjects(currentClass?.subjects || []);
  const optionalLanguageSubjects = subjects.filter(isOptionalOrLanguageSubject);
  const classStudents = currentClass?.students || [];

  const perStudentSummaries = classStudents.map((st) => {
    const stGrades = st.id === selectedStudentId ? gradesMap : classAllGrades[st.id] || {};
    let sCoef = 0;
    let sMoyCoef = 0;
    const subjAverages: Record<string, number> = {};

    subjects.forEach((subj) => {
      const g = stGrades[subj.id] || { coefficient: 0, interrogation: 0, devoir1: 0, devoir2: 0 };
      const coef = Number(g.coefficient) || 0;
      const moyDev = (g.devoir1 + g.devoir2) / 2;
      const moyTrim = Number(((g.interrogation + 2 * moyDev) / 3).toFixed(2));
      subjAverages[subj.id] = moyTrim;
      sCoef += coef;
      sMoyCoef += moyTrim * coef;
    });

    const genAvg = sCoef > 0 ? Number((sMoyCoef / sCoef).toFixed(2)) : 0;
    return { studentId: st.id, subjAverages, genAvg };
  });

  const bulletinRows = subjects.map((s) => {
    const g = gradesMap[s.id] || {
      coefficient: 0,
      interrogation: 0,
      devoir1: 0,
      devoir2: 0,
      appreciation: '',
      status: 'DRAFT',
    };
    const coef = Number(g.coefficient) || 0;
    const moyDev = (g.devoir1 + g.devoir2) / 2;
    const moyTrim = Number(((g.interrogation + 2 * moyDev) / 3).toFixed(2));
    const moyCoef = Number((moyTrim * coef).toFixed(2));

    const allScoresForSubj = perStudentSummaries.map((item) => item.subjAverages[s.id] ?? 0);
    const autoRangSubj = computeRankFromScores(moyTrim, allScoresForSubj);
    const autoAppSubj =
      g.appreciation && g.appreciation.trim() !== '' ? g.appreciation : getAutoSubjectAppreciation(moyTrim);

    return {
      ...s,
      ...g,
      coefficient: coef,
      moyTrim,
      moyCoef,
      rang: autoRangSubj,
      appreciation: autoAppSubj,
    };
  });

  const totalCoef = bulletinRows.reduce((acc, r) => acc + r.coefficient, 0);
  const totalMoyCoef = Number(bulletinRows.reduce((acc, r) => acc + r.moyCoef, 0).toFixed(2));
  const moyenneTrimestrielle = totalCoef > 0 ? Number((totalMoyCoef / totalCoef).toFixed(2)) : 0;

  const allClassGenAverages = perStudentSummaries.map((item) => item.genAvg);
  const autoRangGeneral = computeRankFromScores(moyenneTrimestrielle, allClassGenAverages);
  const autoForteMoyenne =
    allClassGenAverages.length > 0 ? Math.max(...allClassGenAverages).toFixed(2) : '0.00';
  const autoFaibleMoyenne =
    allClassGenAverages.length > 0 ? Math.min(...allClassGenAverages).toFixed(2) : '0.00';

  const computedMoyAnnuelle =
    moyT1Val !== '' && moyT2Val !== ''
      ? Number(((parseFloat(moyT1Val) + parseFloat(moyT2Val) + moyenneTrimestrielle) / 3).toFixed(2))
      : undefined;

  const effectiveClasses: SchoolClass[] =
    accountingData?.classes && accountingData.classes.length > 0 ? accountingData.classes : classes;

  const allAccountingStudents = effectiveClasses.flatMap((cls) =>
    cls.students.map((st) => {
      const grossDue = (cls.inscriptionFee || 0) + (cls.tuitionFee || 0);
      const disc = discountsMap[st.id];
      const discountAmount = disc ? Math.min(grossDue, disc.amount) : 0;
      const due = Math.max(0, grossDue - discountAmount);
      const paid = (st.payments || []).reduce((acc, p) => acc + p.amount, 0);
      return {
        ...st,
        classId: cls.id,
        className: cls.name,
        cycle: cls.cycle || 'SECONDAIRE',
        tuitionFee: cls.tuitionFee || 0,
        grossDue,
        discountAmount,
        discountReason: disc?.reason || '',
        discountFamily: disc?.familyName || '',
        due,
        paid,
        remaining: Math.max(0, due - paid),
      };
    })
  );

  const filteredAccountingStudents = allAccountingStudents.filter((st) => {
    const matchesCycle = cycleFilter === 'ALL' || st.cycle === cycleFilter;
    const q = searchAccounting.toLowerCase();
    return (
      matchesCycle &&
      (!q ||
        st.matricule.toLowerCase().includes(q) ||
        st.lastName.toLowerCase().includes(q) ||
        st.firstName.toLowerCase().includes(q) ||
        st.className.toLowerCase().includes(q) ||
        st.discountFamily.toLowerCase().includes(q))
    );
  });

  const computedClassStats = effectiveClasses.map((cls) => {
    const count = cls.students.length;
    const boys = cls.students.filter((s) => s.gender === 'M').length;
    const girls = cls.students.filter((s) => s.gender === 'F').length;
    const grossExpected = count * ((cls.tuitionFee || 0) + (cls.inscriptionFee || 0));
    const classDiscounts = cls.students.reduce((sum, st) => {
      const d = discountsMap[st.id];
      return sum + (d ? d.amount : 0);
    }, 0);
    const expected = Math.max(0, grossExpected - classDiscounts);
    const collected = cls.students.reduce(
      (sum, st) => sum + (st.payments || []).reduce((pSum, p) => pSum + p.amount, 0),
      0
    );
    return {
      id: cls.id,
      name: cls.name,
      cycle: cls.cycle || 'SECONDAIRE',
      studentCount: count,
      boys,
      girls,
      grossExpected,
      discounts: classDiscounts,
      expected,
      collected,
      remaining: Math.max(0, expected - collected),
    };
  });

  const allDiscountsList = Object.values(discountsMap);
  const totalDiscountsGranted = computedClassStats.reduce((s, c) => s + c.discounts, 0);

  const statsSummary = {
    totalStudents: computedClassStats.reduce((s, c) => s + c.studentCount, 0),
    primaireStudents: computedClassStats
      .filter((c) => c.cycle === 'PRIMAIRE')
      .reduce((s, c) => s + c.studentCount, 0),
    secondaireStudents: computedClassStats
      .filter((c) => c.cycle !== 'PRIMAIRE')
      .reduce((s, c) => s + c.studentCount, 0),
    boysCount: computedClassStats.reduce((s, c) => s + c.boys, 0),
    girlsCount: computedClassStats.reduce((s, c) => s + c.girls, 0),
    totalDiscounts: totalDiscountsGranted,
    discountedStudentsCount: allDiscountsList.filter((d) => d.amount > 0).length,
    totalCollectedRevenue: computedClassStats.reduce((s, c) => s + c.collected, 0),
    totalExpenses: accountingData?.stats.totalExpenses || 0,
    netBalance:
      computedClassStats.reduce((s, c) => s + c.collected, 0) - (accountingData?.stats.totalExpenses || 0),
  };

  const filteredStaffList = staffList.filter((m) => {
    if (staffFilter === 'ALL') return true;
    if (staffFilter === 'ADMIN') return m.role !== 'TEACHER';
    if (staffFilter === 'PRIMAIRE') {
      return (
        m.role === 'TEACHER' &&
        (/^\[PRIMAIRE\]/i.test(m.fullName) ||
          (m.subjectsTaught || []).some((st) => st.subject?.class?.cycle === 'PRIMAIRE'))
      );
    }
    return m.role === 'TEACHER' && !/^\[PRIMAIRE\]/i.test(m.fullName);
  });

  const selectedDiscStudentObj = allAccountingStudents.find((s) => s.id === discStudentId);
  const pendingPayStudentObj = allAccountingStudents.find((s) => s.id === payStudentId);

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row">
      <aside className="w-full md:w-64 bg-[#0f294a] text-white flex flex-col justify-between print:hidden">
        <div>
          <div className="p-4 border-b border-slate-700 flex items-center gap-3">
            <img
              src="/logo-csb.png"
              alt="Logo CSB"
              className="w-12 h-12 object-contain bg-white rounded-full p-1 shrink-0"
            />
            <div>
              <h2 className="font-bold text-xs leading-tight">CSB PHILADELPHIA</h2>
              <p className="text-[10px] text-amber-400 mt-0.5">{user.role}</p>
            </div>
          </div>

          <div className="px-4 py-3 border-b border-slate-700 bg-[#0a1d36]">
            <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-amber-300 mb-1">
              <Calendar className="w-3.5 h-3.5" /> Année Scolaire
            </label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="w-full bg-[#163863] text-white border border-slate-600 rounded-lg px-2.5 py-1.5 text-xs font-bold"
            >
              {ACADEMIC_YEARS.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <nav className="p-3 flex md:flex-col gap-1.5 overflow-x-auto">
            {canInscribe && (
              <button
                onClick={() => setActiveTab('inscription')}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs md:text-sm font-medium whitespace-nowrap cursor-pointer ${
                  activeTab === 'inscription'
                    ? 'bg-amber-500 text-[#0f294a] font-bold'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                <UserPlus className="w-4 h-4" /> Inscriptions &amp; Classes
              </button>
            )}
            {user.role !== 'ACCOUNTANT' && (
              <button
                onClick={() => setActiveTab('grades')}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs md:text-sm font-medium whitespace-nowrap cursor-pointer ${
                  activeTab === 'grades'
                    ? 'bg-amber-500 text-[#0f294a] font-bold'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                <BookOpen className="w-4 h-4" /> Saisie des Notes
              </button>
            )}
            {user.role !== 'TEACHER' && user.role !== 'ACCOUNTANT' && (
              <button
                onClick={() => setActiveTab('bulletins')}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs md:text-sm font-medium whitespace-nowrap cursor-pointer ${
                  activeTab === 'bulletins'
                    ? 'bg-amber-500 text-[#0f294a] font-bold'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                <FileText className="w-4 h-4" /> Bulletin Officiel
              </button>
            )}
            {(canAccessAccounting || user.role === 'SECRETARY') && (
              <button
                onClick={() => setActiveTab('frmInscription')}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs md:text-sm font-medium whitespace-nowrap cursor-pointer ${
                  activeTab === 'frmInscription'
                    ? 'bg-amber-500 text-[#0f294a] font-bold'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                <Wallet className="w-4 h-4" /> frmInscription (Scolarité)
              </button>
            )}
            {canAccessAccounting && (
              <button
                onClick={() => setActiveTab('fraisGeneraux')}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs md:text-sm font-medium whitespace-nowrap cursor-pointer ${
                  activeTab === 'fraisGeneraux'
                    ? 'bg-amber-500 text-[#0f294a] font-bold'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                <Receipt className="w-4 h-4" /> Frais Généraux
              </button>
            )}
            {(canAccessAccounting || user.role === 'SECRETARY') && (
              <button
                onClick={() => setActiveTab('stats')}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs md:text-sm font-medium whitespace-nowrap cursor-pointer ${
                  activeTab === 'stats'
                    ? 'bg-amber-500 text-[#0f294a] font-bold'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                <BarChart3 className="w-4 h-4" /> Statistiques &amp; Effectifs
              </button>
            )}
            {isDirection && (
              <button
                onClick={() => setActiveTab('staff')}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs md:text-sm font-medium whitespace-nowrap cursor-pointer ${
                  activeTab === 'staff'
                    ? 'bg-amber-500 text-[#0f294a] font-bold'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                <ShieldCheck className="w-4 h-4" /> Équipe &amp; Enseignants
              </button>
            )}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-700">
          <p className="text-xs font-semibold truncate mb-2">{user.fullName}</p>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 text-white py-2 rounded-lg text-xs font-bold cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Déconnexion
          </button>
        </div>
      </aside>

      <main className="flex-1 p-4 md:p-6 overflow-y-auto">
        {error && (
          <div className="mb-4 bg-red-50 border-l-4 border-red-600 p-3 rounded flex items-center gap-2 text-sm text-red-700 print:hidden">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {successMsg && (
          <div className="mb-4 bg-emerald-50 border-l-4 border-emerald-600 p-3 rounded flex items-center gap-2 text-sm text-emerald-800 print:hidden">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {(activeTab === 'inscription' || activeTab === 'grades' || activeTab === 'bulletins') && (
          <div className="bg-white p-4 rounded-xl border border-slate-200 mb-6 flex flex-wrap gap-4 items-center justify-between print:hidden">
            <div className="flex flex-wrap gap-3 items-center w-full">
              <div className="min-w-[200px] flex-1 sm:flex-initial">
                <label className="block text-[11px] font-bold text-slate-500 uppercase">
                  {user.role === 'TEACHER' ? 'Mes Classes Attribuées' : `Classe (${selectedYear})`}
                </label>
                <select
                  value={selectedClassId}
                  onChange={(e) => {
                    const cid = e.target.value;
                    setSelectedClassId(cid);
                    const cls = classes.find((c) => c.id === cid);
                    setSelectedStudentId(cls?.students[0]?.id || '');
                  }}
                  className="w-full border rounded-lg px-3 py-1.5 text-sm font-semibold text-[#0f294a]"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      [{c.cycle || 'SECONDAIRE'}] {c.name} ({c.students.length} élèves)
                    </option>
                  ))}
                </select>
              </div>
              <div className="min-w-[220px] flex-1 sm:flex-initial">
                <label className="block text-[11px] font-bold text-slate-500 uppercase">Élève</label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full border rounded-lg px-3 py-1.5 text-sm font-semibold text-[#0f294a]"
                >
                  {currentClass?.students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.lastName} {s.firstName} ({s.matricule})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase">Trimestre</label>
                <select
                  value={trimester}
                  onChange={(e) => setTrimester(e.target.value as 'T1' | 'T2' | 'T3')}
                  className="border rounded-lg px-3 py-1.5 text-sm font-semibold text-[#0f294a]"
                >
                  <option value="T1">1er TRIMESTRE</option>
                  <option value="T2">2ème TRIMESTRE</option>
                  <option value="T3">3ème TRIMESTRE</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {/* ONGLET 1 : INSCRIPTION & CLASSES */}
        {activeTab === 'inscription' && canInscribe && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
              <h3 className="font-bold text-lg text-[#0f294a] mb-4 flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-amber-500" />
                {editingStudentId
                  ? `Modifier : ${lastName} ${firstName}`
                  : `Inscrire un Élève en : ${currentClass?.name || ''} (${selectedYear})`}
              </h3>
              <form onSubmit={handleInscribeOrUpdateStudent} className="space-y-4 text-sm">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold">
                      Numéro Matricule (Séquentiel global sur tout le cycle) *
                    </label>
                    <button
                      type="button"
                      onClick={() => setMatricule(generateAutoMatricule(currentClass, classes, selectedYear))}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0f294a] hover:underline cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" /> Régénérer
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    placeholder={currentClass?.cycle === 'PRIMAIRE' ? 'Ex: PHIL26P-CI-001' : 'Ex: PHIL26S-6e-001'}
                    value={matricule}
                    onChange={(e) => setMatricule(e.target.value.toUpperCase())}
                    className="w-full border border-amber-400 bg-amber-50/40 font-mono font-bold text-[#0f294a] rounded-lg px-3 py-2"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Nom *</label>
                    <input
                      type="text"
                      required
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      className="w-full border rounded-lg px-3 py-2 uppercase"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Prénoms *</label>
                    <input
                      type="text"
                      required
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      className="w-full border rounded-lg px-3 py-2"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Date de naissance *</label>
                    <input
                      type="date"
                      required
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      className="w-full border rounded-lg px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Sexe *</label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      className="w-full border rounded-lg px-3 py-2"
                    >
                      <option value="F">Féminin (F)</option>
                      <option value="M">Masculin (M)</option>
                    </select>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="repeat"
                    checked={isRepeating}
                    onChange={(e) => setIsRepeating(e.target.checked)}
                  />
                  <label htmlFor="repeat" className="font-medium">
                    Élève Redoublant(e)
                  </label>
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 bg-[#0f294a] hover:bg-[#183d6d] text-white font-bold py-2.5 rounded-lg cursor-pointer"
                  >
                    {editingStudentId ? 'Enregistrer les modifications' : "Enregistrer l'inscription"}
                  </button>
                  {editingStudentId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingStudentId(null);
                        setMatricule(generateAutoMatricule(currentClass, classes, selectedYear));
                        setLastName('');
                        setFirstName('');
                      }}
                      className="px-4 py-2.5 border rounded-lg font-semibold cursor-pointer"
                    >
                      Annuler
                    </button>
                  )}
                </div>
              </form>
            </div>

            <div className="space-y-6">
              <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <h3 className="font-bold text-base text-[#0f294a] mb-3 flex items-center gap-2">
                  <PlusCircle className="w-5 h-5 text-emerald-600" /> Ouvrir une classe ({selectedYear})
                </h3>
                <form onSubmit={handleCreateClass} className="space-y-3 text-sm">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Cycle *</label>
                      <select
                        value={newClassCycle}
                        onChange={(e) => setNewClassCycle(e.target.value as 'PRIMAIRE' | 'SECONDAIRE')}
                        className="w-full border rounded-lg px-3 py-2"
                      >
                        <option value="PRIMAIRE">PRIMAIRE (CI - CM2)</option>
                        <option value="SECONDAIRE">SECONDAIRE (6ème - Tle)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Nom de la classe *</label>
                      <input
                        type="text"
                        required
                        placeholder="Ex: 6ème, 2nde A, Tle B..."
                        value={newClassName}
                        onChange={(e) => setNewClassName(e.target.value)}
                        className="w-full border rounded-lg px-3 py-2"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Frais Inscription (FCFA)</label>
                      <input
                        type="number"
                        value={newClassInscriptionFee}
                        onChange={(e) => setNewClassInscriptionFee(e.target.value)}
                        className="w-full border rounded-lg px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Scolarité Annuelle (FCFA)</label>
                      <input
                        type="number"
                        value={newClassTuitionFee}
                        onChange={(e) => setNewClassTuitionFee(e.target.value)}
                        className="w-full border rounded-lg px-3 py-2"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2 rounded-lg text-sm cursor-pointer"
                  >
                    Créer la classe pour {selectedYear}
                  </button>
                </form>
              </div>

              <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="font-bold text-base text-[#0f294a] flex items-center gap-2">
                    <Users className="w-5 h-5 text-[#0f294a]" /> Inscrits en {currentClass?.name} (
                    {currentClass?.students.length || 0})
                  </h3>
                  {isDirection && currentClass && (
                    <button
                      onClick={() => handleDeleteClass(currentClass)}
                      className="inline-flex items-center gap-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold px-2.5 py-1 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Supprimer cette classe
                    </button>
                  )}
                </div>
                <ul className="divide-y text-sm">
                  {currentClass?.students.map((st) => (
                    <li key={st.id} className="py-2.5 flex justify-between items-center gap-2">
                      <div>
                        <strong className="font-mono text-xs text-slate-500 mr-2">{st.matricule}</strong>
                        <strong>{st.lastName}</strong> {st.firstName} ({st.gender})
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => startEditStudent(st)}
                          className="p-1.5 text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {isDirection && (
                          <button
                            onClick={() => handleDeleteStudent(st)}
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* ONGLET 2 : SAISIE DES NOTES & COEFFICIENTS */}
        {activeTab === 'grades' && (
          <div className="bg-white p-4 md:p-6 rounded-xl shadow-sm border border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-lg text-[#0f294a]">
                  Saisie des Notes &amp; Coefficients — {currentStudent?.lastName} {currentStudent?.firstName}
                </h3>
                <p className="text-xs text-slate-500">
                  {is2ndeToTle
                    ? 'Classe de 2nde à Tle : aucun coefficient automatique. Saisissez librement chaque coefficient puis validez.'
                    : 'Saisissez le coefficient dans la case Coef puis cliquez sur Valider & Verrouiller.'}
                </p>
              </div>
              {isDirection && currentClass && (
                <button
                  onClick={handleResetClassCoefs}
                  className="bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-xs font-bold px-3 py-1.5 rounded-lg cursor-pointer"
                >
                  Mettre tous les coefs à 0
                </button>
              )}
            </div>

            {/* ENCART COCHABLE POUR LES LANGUES / OPTIONS MAÎTRISÉES PAR L'ÉLÈVE */}
            {optionalLanguageSubjects.length > 0 && currentStudent && (
              <div className="bg-amber-50/70 border border-amber-300 rounded-xl p-3.5">
                <p className="text-xs font-extrabold text-[#0f294a] uppercase mb-1">
                  Langues &amp; Options maîtrisées par {currentStudent.lastName} {currentStudent.firstName}
                </p>
                <p className="text-[11px] text-slate-600 mb-2.5">
                  Cochez les langues ou options choisies / maîtrisées par l&apos;élève et attribuez directement leur
                  coefficient :
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {optionalLanguageSubjects.map((optSubj) => {
                    const row = gradesMap[optSubj.id] || {
                      coefficient: 0,
                      interrogation: 0,
                      devoir1: 0,
                      devoir2: 0,
                      appreciation: '',
                      status: 'DRAFT',
                    };
                    const isChecked = Number(row.coefficient) > 0;
                    return (
                      <div
                        key={optSubj.id}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs ${
                          isChecked
                            ? 'bg-white border-amber-500 shadow-xs'
                            : 'bg-white/60 border-slate-200 text-slate-500'
                        }`}
                      >
                        <label className="inline-flex items-center gap-2 font-bold text-[#0f294a] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => {
                              const nextCoef = e.target.checked ? (row.coefficient > 0 ? row.coefficient : 2) : 0;
                              updateLocalGrade(optSubj.id, 'coefficient', String(nextCoef));
                              saveGradeRow(optSubj.id, false, nextCoef);
                            }}
                          />
                          <span>{optSubj.name}</span>
                        </label>
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] font-semibold text-slate-500">Coef :</span>
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            placeholder="0"
                            value={row.coefficient === 0 ? '' : row.coefficient}
                            onChange={(e) => updateLocalGrade(optSubj.id, 'coefficient', e.target.value)}
                            className="w-14 border border-amber-400 rounded px-1.5 py-0.5 text-center font-extrabold text-[#0f294a]"
                          />
                          <button
                            type="button"
                            onClick={() => saveGradeRow(optSubj.id, false)}
                            title="Enregistrer le coefficient"
                            className="p-1 bg-[#0f294a] hover:bg-[#183d6d] text-white rounded cursor-pointer"
                          >
                            <Save className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {subjects.length === 0 ? (
              <div className="bg-amber-50 border border-amber-200 p-4 rounded-lg text-sm text-amber-900">
                Aucune matière attribuée sur cette classe pour le moment.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs md:text-sm">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 uppercase border-b">
                      <th className="py-2 px-2">Discipline</th>
                      <th className="py-2 px-2 text-center">Coef</th>
                      <th className="py-2 px-2 text-center">Interro</th>
                      <th className="py-2 px-2 text-center">Dev 1</th>
                      <th className="py-2 px-2 text-center">Dev 2</th>
                      <th className="py-2 px-2">Appréciation (Auto)</th>
                      <th className="py-2 px-2 text-center">Action / Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {subjects.map((subj) => {
                      const g = gradesMap[subj.id] || {
                        coefficient: 0,
                        interrogation: 0,
                        devoir1: 0,
                        devoir2: 0,
                        appreciation: '',
                        status: 'DRAFT',
                      };
                      const isLocked = g.status === 'LOCKED' || g.status === 'VALIDATED';
                      const readOnly = isLocked && !isDirection;

                      return (
                        <tr key={subj.id} className={isLocked ? 'bg-slate-50' : ''}>
                          <td className="py-2 px-2 font-semibold text-[#0f294a]">{subj.name}</td>
                          <td className="py-2 px-2 text-center">
                            <input
                              type="number"
                              step="0.5"
                              min="0"
                              placeholder="Coef"
                              value={g.coefficient === 0 ? '' : g.coefficient}
                              onChange={(e) => updateLocalGrade(subj.id, 'coefficient', e.target.value)}
                              className="w-16 border border-amber-400 bg-white font-bold text-[#0f294a] rounded px-1.5 py-1 text-center"
                            />
                          </td>
                          <td className="py-2 px-2 text-center">
                            <input
                              type="number"
                              step="0.25"
                              disabled={readOnly}
                              value={g.interrogation}
                              onChange={(e) => updateLocalGrade(subj.id, 'interrogation', e.target.value)}
                              className="w-16 border rounded px-1 py-1 text-center disabled:bg-slate-200"
                            />
                          </td>
                          <td className="py-2 px-2 text-center">
                            <input
                              type="number"
                              step="0.25"
                              disabled={readOnly}
                              value={g.devoir1}
                              onChange={(e) => updateLocalGrade(subj.id, 'devoir1', e.target.value)}
                              className="w-16 border rounded px-1 py-1 text-center disabled:bg-slate-200"
                            />
                          </td>
                          <td className="py-2 px-2 text-center">
                            <input
                              type="number"
                              step="0.25"
                              disabled={readOnly}
                              value={g.devoir2}
                              onChange={(e) => updateLocalGrade(subj.id, 'devoir2', e.target.value)}
                              className="w-16 border rounded px-1 py-1 text-center disabled:bg-slate-200"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="text"
                              disabled={readOnly}
                              placeholder="Auto..."
                              value={g.appreciation}
                              onChange={(e) => updateLocalGrade(subj.id, 'appreciation', e.target.value)}
                              className="w-28 border rounded px-2 py-1 disabled:bg-slate-200"
                            />
                          </td>
                          <td className="py-2 px-2 text-center whitespace-nowrap">
                            {isLocked ? (
                              <div className="inline-flex items-center gap-1">
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 bg-amber-100 px-2 py-1 rounded">
                                  <Lock className="w-3 h-3" /> Verrouillé
                                </span>
                                {(isDirection || user?.role === 'TEACHER') && (
                                  <button
                                    onClick={() => saveGradeRow(subj.id, true)}
                                    className="p-1 bg-[#0f294a] text-white rounded cursor-pointer"
                                    title="Enregistrer le coefficient / note"
                                  >
                                    <Save className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {isDirection && (
                                  <button
                                    onClick={() => unlockGradeRow(g.id)}
                                    className="p-1 bg-emerald-600 text-white rounded cursor-pointer"
                                    title="Déverrouiller"
                                  >
                                    <Unlock className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            ) : (
                              <button
                                onClick={() => saveGradeRow(subj.id, true)}
                                className="inline-flex items-center gap-1 bg-[#0f294a] hover:bg-[#183d6d] text-white text-xs font-bold px-2.5 py-1 rounded cursor-pointer"
                              >
                                <Save className="w-3 h-3 text-amber-400" /> Valider &amp; Verrouiller
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ONGLET 3 : BULLETIN OFFICIEL */}
        {activeTab === 'bulletins' && currentStudent && (
          <div className="space-y-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3 text-xs print:hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                <div>
                  <span className="font-bold text-[#0f294a] uppercase block">
                    Bulletin généré automatiquement — Rang général :{' '}
                    <span className="text-amber-700">{autoRangGeneral}</span> | Forte moy :{' '}
                    <span className="text-emerald-700">{autoForteMoyenne}/20</span> | Faible moy :{' '}
                    <span className="text-red-700">{autoFaibleMoyenne}/20</span>
                  </span>
                </div>
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-2 bg-[#0f294a] hover:bg-[#183d6d] text-white text-xs font-bold px-4 py-2 rounded-lg cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-amber-400" /> Imprimer / Exporter PDF
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-0.5">
                    Appréciation Chef d&apos;Établissement (laisser vide = automatique)
                  </label>
                  <input
                    type="text"
                    placeholder={getAutoPrincipalAppreciation(moyenneTrimestrielle)}
                    value={customPrincipalAppreciation}
                    onChange={(e) => setCustomPrincipalAppreciation(e.target.value)}
                    className="w-full border rounded px-2 py-1"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-4">
                  <span className="font-semibold text-slate-600">Décision du Conseil :</span>
                  {[
                    { key: 'tableauHonneur', label: "Tableau d'honneur" },
                    { key: 'encouragements', label: 'Encouragements' },
                    { key: 'felicitation', label: 'Félicitation' },
                    { key: 'blame', label: 'Blâme' },
                    { key: 'exclu', label: 'Exclu' },
                  ].map((d) => (
                    <label key={d.key} className="inline-flex items-center gap-1 cursor-pointer font-medium">
                      <input
                        type="checkbox"
                        checked={councilDecisions[d.key as keyof typeof councilDecisions]}
                        onChange={(e) =>
                          setCouncilDecisions((prev) => ({ ...prev, [d.key]: e.target.checked }))
                        }
                      />
                      {d.label}
                    </label>
                  ))}
                </div>
              </div>

              {trimester === 'T3' && (
                <div className="grid grid-cols-2 md:grid-cols-5 gap-2 pt-2 border-t border-dashed">
                  <div>
                    <label className="block font-semibold text-amber-800 mb-0.5">Moy. 1er Trim.</label>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Ex: 12.40"
                      value={moyT1Val}
                      onChange={(e) => setMoyT1Val(e.target.value)}
                      className="w-full border border-amber-300 rounded px-2 py-1"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-amber-800 mb-0.5">Moy. 2ème Trim.</label>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Ex: 13.10"
                      value={moyT2Val}
                      onChange={(e) => setMoyT2Val(e.target.value)}
                      className="w-full border border-amber-300 rounded px-2 py-1"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-amber-800 mb-0.5">Rang Annuel</label>
                    <input
                      type="text"
                      placeholder="Ex: 3ème"
                      value={rangAnnuelVal}
                      onChange={(e) => setRangAnnuelVal(e.target.value)}
                      className="w-full border border-amber-300 rounded px-2 py-1"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-amber-800 mb-0.5">Forte moy. Annuelle</label>
                    <input
                      type="text"
                      placeholder="Ex: 16.80"
                      value={forteMoyAnnuelleVal}
                      onChange={(e) => setForteMoyAnnuelleVal(e.target.value)}
                      className="w-full border border-amber-300 rounded px-2 py-1"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-amber-800 mb-0.5">Faible moy. Annuelle</label>
                    <input
                      type="text"
                      placeholder="Ex: 08.10"
                      value={faibleMoyAnnuelleVal}
                      onChange={(e) => setFaibleMoyAnnuelleVal(e.target.value)}
                      className="w-full border border-amber-300 rounded px-2 py-1"
                    />
                  </div>
                </div>
              )}
            </div>

            {renderOfficialBulletinSheet({
              studentLastName: currentStudent.lastName,
              studentFirstName: currentStudent.firstName,
              studentMatricule: currentStudent.matricule,
              isRepeatingStudent: currentStudent.isRepeating,
              className: currentClass?.name || '',
              classSize: currentClass?.students.length || 0,
              trim: trimester,
              rows: bulletinRows,
              tCoef: totalCoef,
              tMoyCoef: totalMoyCoef,
              moyTrimestrielle: moyenneTrimestrielle,
              rangGen: autoRangGeneral,
              forteMoy: autoForteMoyenne,
              faibleMoy: autoFaibleMoyenne,
              moyT1: moyT1Val,
              moyT2: moyT2Val,
              moyAnn: computedMoyAnnuelle,
              rangAnn: rangAnnuelVal,
              forteMoyAnn: forteMoyAnnuelleVal,
              faibleMoyAnn: faibleMoyAnnuelleVal,
              chefAppreciation: customPrincipalAppreciation,
            })}
          </div>
        )}

        {/* ONGLET 4 : frmInscription */}
        {activeTab === 'frmInscription' && (
          <div className="space-y-6">
            {showPaymentConfirm && pendingPayStudentObj && (
              <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 print:hidden">
                <div className="bg-white max-w-md w-full rounded-2xl shadow-2xl border-2 border-[#0f294a] overflow-hidden">
                  <div className="bg-[#0f294a] text-white p-4">
                    <h4 className="font-extrabold text-sm uppercase">Confirmation d&apos;encaissement</h4>
                    <p className="text-xs text-amber-300 mt-0.5">
                      Veuillez vérifier attentivement les informations avant de valider :
                    </p>
                  </div>
                  <div className="p-5 space-y-2.5 text-sm">
                    <div className="flex justify-between border-b pb-1.5">
                      <span className="text-slate-500">Élève :</span>
                      <strong className="text-[#0f294a] uppercase">
                        {pendingPayStudentObj.lastName} {pendingPayStudentObj.firstName}
                      </strong>
                    </div>
                    <div className="flex justify-between border-b pb-1.5">
                      <span className="text-slate-500">Matricule / Classe :</span>
                      <strong>
                        {pendingPayStudentObj.matricule} ({pendingPayStudentObj.className})
                      </strong>
                    </div>
                    <div className="flex justify-between border-b pb-1.5">
                      <span className="text-slate-500">Libellé :</span>
                      <strong className="text-amber-800">{payType}</strong>
                    </div>
                    <div className="flex justify-between border-b pb-1.5">
                      <span className="text-slate-500">Mode de paiement :</span>
                      <strong>{payMethod}</strong>
                    </div>
                    <div className="flex justify-between bg-emerald-50 p-2.5 rounded-lg border border-emerald-200">
                      <span className="font-bold text-emerald-900">Montant à encaisser :</span>
                      <strong className="text-base font-extrabold text-emerald-700">
                        {Number(payAmount).toLocaleString()} FCFA
                      </strong>
                    </div>
                    <p className="text-xs text-center font-semibold text-slate-700 pt-2">
                      Ces informations sont-elles vraiment correctes ?
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3 p-4 bg-slate-50 border-t">
                    <button
                      type="button"
                      onClick={() => setShowPaymentConfirm(false)}
                      className="w-full py-2.5 px-4 rounded-lg border border-red-300 bg-white hover:bg-red-50 text-red-700 font-extrabold text-xs uppercase cursor-pointer"
                    >
                      Non, corriger
                    </button>
                    <button
                      type="button"
                      onClick={executeConfirmedPayment}
                      className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs uppercase cursor-pointer"
                    >
                      Oui, valider &amp; générer reçu
                    </button>
                  </div>
                </div>
              </div>
            )}

            {printedReceipt && (
              <div className="bg-slate-50 max-w-3xl mx-auto p-5 border-2 border-slate-400 rounded-xl shadow-lg space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-[#0f294a] print:hidden">
                  <span>Aperçu A4 — Reçu sur 2 coupons (Souche École + Coupon Parent/Élève)</span>
                  <button
                    onClick={() => setPrintedReceipt(null)}
                    className="border bg-white px-2.5 py-1 rounded font-semibold cursor-pointer"
                  >
                    Fermer
                  </button>
                </div>

                {renderSingleCouponPreview(printedReceipt, 'COUPON 1/2 — SOUCHE ÉCOLE / COMPTABILITÉ')}

                <div className="border-t-2 border-dashed border-slate-500 my-2 text-center">
                  <span className="bg-slate-50 px-2 text-[10px] font-bold text-slate-600 relative -top-2.5">
                    ✂ DÉCOUPER ICI (FORMAT A4 — 2 COUPONS) ✂
                  </span>
                </div>

                {renderSingleCouponPreview(printedReceipt, 'COUPON 2/2 — COUPON PARENT / ÉLÈVE')}

                <div className="flex flex-wrap justify-end gap-2 pt-2 border-t print:hidden">
                  <button
                    onClick={() => handleDownloadReceiptFile(printedReceipt)}
                    className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded text-xs font-bold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Télécharger le reçu (2 coupons A4)
                  </button>
                  <button
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 bg-[#0f294a] hover:bg-[#183d6d] text-white px-3 py-1.5 rounded text-xs font-bold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-amber-400" /> Imprimer A4 / PDF
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 print:hidden">
              <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <h3 className="font-bold text-lg text-[#0f294a] mb-3 flex items-center gap-2">
                  <Wallet className="w-5 h-5 text-emerald-600" /> frmInscription — Encaisser un versement ({selectedYear})
                </h3>
                <form onSubmit={handleRequestPaymentConfirm} className="space-y-3 text-sm">
                  <div>
                    <label className="block font-semibold mb-1">
                      Élève inscrit ({allAccountingStudents.length}) *
                    </label>
                    <select
                      required
                      value={payStudentId}
                      onChange={(e) => setPayStudentId(e.target.value)}
                      className="w-full border rounded-lg px-3 py-2 font-semibold text-[#0f294a]"
                    >
                      <option value="">-- Sélectionner un élève --</option>
                      {allAccountingStudents.map((st) => (
                        <option key={st.id} value={st.id}>
                          [{st.cycle} - {st.className}] {st.lastName} {st.firstName} ({st.matricule}) — Reste:{' '}
                          {st.remaining.toLocaleString()} F{' '}
                          {st.discountAmount > 0 ? `(Réd: -${st.discountAmount.toLocaleString()} F)` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Montant versé (FCFA) *</label>
                      <input
                        type="number"
                        required
                        min="100"
                        placeholder="Ex: 25000"
                        value={payAmount}
                        onChange={(e) => setPayAmount(e.target.value)}
                        className="w-full border rounded-lg px-3 py-2 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Mode de paiement</label>
                      <select
                        value={payMethod}
                        onChange={(e) => setPayMethod(e.target.value)}
                        className="w-full border rounded-lg px-3 py-2"
                      >
                        <option value="ESPECES">Espèces (Caisse)</option>
                        <option value="MTN_MOMO">MTN MoMo</option>
                        <option value="MOOV_MONEY">Moov Money</option>
                        <option value="VIREMENT">Virement / Chèque</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Libellé / Tranche</label>
                    <select
                      value={payType}
                      onChange={(e) => setPayType(e.target.value)}
                      className="w-full border rounded-lg px-3 py-2"
                    >
                      <option value="FRAIS D'INSCRIPTION">Frais d&apos;Inscription</option>
                      <option value="SCOLARITE - 1ERE TRANCHE">Scolarité — 1ère Tranche</option>
                      <option value="SCOLARITE - 2EME TRANCHE">Scolarité — 2ème Tranche</option>
                      <option value="SCOLARITE - 3EME TRANCHE">Scolarité — 3ème Tranche</option>
                      <option value="FRAIS D'EXAMEN">Frais d&apos;Examen</option>
                      <option value="FRAIS DE TD">Frais de TD</option>
                      <option value="SOLDE COMPLET">Solde Complet</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 rounded-lg cursor-pointer"
                  >
                    Valider le paiement &amp; Générer le reçu
                  </button>
                </form>
              </div>

              <div className="bg-white p-6 rounded-xl shadow-sm border-2 border-amber-400/70">
                <h3 className="font-bold text-base text-[#0f294a] mb-1 flex items-center gap-2">
                  <Percent className="w-5 h-5 text-amber-600" /> Espace Réductions (Famille Nombreuse / Inscription
                  Anticipée)
                </h3>
                <p className="text-xs text-slate-500 mb-3">
                  Accordez une remise sur la scolarité (plusieurs enfants d&apos;un même parent ou inscription rapide).
                  Ce montant est déduit du dû de l&apos;élève et affiché dans les statistiques.
                </p>
                <form onSubmit={handleSaveStudentDiscount} className="space-y-3 text-sm">
                  <div>
                    <label className="block font-semibold mb-1">Élève bénéficiaire *</label>
                    <select
                      required
                      value={discStudentId}
                      onChange={(e) => {
                        const sid = e.target.value;
                        setDiscStudentId(sid);
                        const existing = discountsMap[sid];
                        if (existing) {
                          setDiscReason(existing.reason);
                          setDiscAmount(String(existing.amount));
                          setDiscFamilyName(existing.familyName || '');
                        } else {
                          const st = allAccountingStudents.find((s) => s.id === sid);
                          setDiscFamilyName(st ? `Famille ${st.lastName}` : '');
                          setDiscAmount('');
                        }
                      }}
                      className="w-full border rounded-lg px-3 py-2 font-semibold text-[#0f294a]"
                    >
                      <option value="">-- Choisir un élève --</option>
                      {allAccountingStudents.map((st) => (
                        <option key={st.id} value={st.id}>
                          [{st.className}] {st.lastName} {st.firstName} ({st.matricule}) — Scolarité:{' '}
                          {st.tuitionFee.toLocaleString()} F
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Motif de la réduction *</label>
                      <select
                        value={discReason}
                        onChange={(e) => setDiscReason(e.target.value)}
                        className="w-full border rounded-lg px-3 py-2"
                      >
                        <option value="FAMILLE NOMBREUSE (FRATRIE)">Famille nombreuse (Fratrie)</option>
                        <option value="INSCRIPTION ANTICIPEE (PAIEMENT RAPIDE)">
                          Inscription anticipée (Paiement rapide)
                        </option>
                        <option value="BOURSE / CAS SOCIAL">Bourse / Cas social</option>
                        <option value="ENFANT DU PERSONNEL">Enfant du personnel CSB</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Famille / Observation</label>
                      <input
                        type="text"
                        placeholder="Ex: Famille MENSAH (3 enfants)"
                        value={discFamilyName}
                        onChange={(e) => setDiscFamilyName(e.target.value)}
                        className="w-full border rounded-lg px-3 py-2"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-semibold">Montant de la réduction (FCFA) *</label>
                      {selectedDiscStudentObj && selectedDiscStudentObj.tuitionFee > 0 && (
                        <div className="flex gap-1 text-[11px]">
                          {[10, 15, 20, 25].map((pct) => (
                            <button
                              key={pct}
                              type="button"
                              onClick={() =>
                                setDiscAmount(
                                  String(Math.round((selectedDiscStudentObj.tuitionFee * pct) / 100))
                                )
                              }
                              className="px-1.5 py-0.5 bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold rounded cursor-pointer"
                            >
                              -{pct}%
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <input
                      type="number"
                      required
                      min="0"
                      placeholder="Ex: 10000 (0 pour retirer)"
                      value={discAmount}
                      onChange={(e) => setDiscAmount(e.target.value)}
                      className="w-full border border-amber-400 bg-amber-50/40 font-bold text-[#0f294a] rounded-lg px-3 py-2"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full bg-amber-500 hover:bg-amber-600 text-[#0f294a] font-extrabold py-2.5 rounded-lg cursor-pointer"
                  >
                    Appliquer la réduction à l&apos;élève
                  </button>
                </form>
              </div>
            </div>

            {canAccessAccounting && (
              <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 print:hidden">
                <h3 className="font-bold text-base text-[#0f294a] mb-3">
                  Tarifs &amp; Cycle par classe ({selectedYear})
                </h3>
                <form
                  onSubmit={handleSaveClassFees}
                  className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end text-sm"
                >
                  <div>
                    <label className="block font-semibold mb-1">Classe</label>
                    <select
                      value={feeClassId}
                      onChange={(e) => {
                        const cls = effectiveClasses.find((c) => c.id === e.target.value);
                        setFeeClassId(e.target.value);
                        if (cls) {
                          setFeeCycle(cls.cycle || 'SECONDAIRE');
                          setFeeInscription(String(cls.inscriptionFee || 0));
                          setFeeTuition(String(cls.tuitionFee || 0));
                        }
                      }}
                      className="w-full border rounded-lg px-3 py-2 font-semibold"
                    >
                      {effectiveClasses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Cycle</label>
                    <select
                      value={feeCycle}
                      onChange={(e) => setFeeCycle(e.target.value as 'PRIMAIRE' | 'SECONDAIRE')}
                      className="w-full border rounded-lg px-3 py-2"
                    >
                      <option value="PRIMAIRE">PRIMAIRE</option>
                      <option value="SECONDAIRE">SECONDAIRE</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Frais Inscription (FCFA)</label>
                    <input
                      type="number"
                      value={feeInscription}
                      onChange={(e) => setFeeInscription(e.target.value)}
                      className="w-full border rounded-lg px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Scolarité Annuelle (FCFA)</label>
                    <input
                      type="number"
                      value={feeTuition}
                      onChange={(e) => setFeeTuition(e.target.value)}
                      className="w-full border rounded-lg px-3 py-2"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full bg-[#0f294a] hover:bg-[#183d6d] text-white font-bold py-2.5 rounded-lg cursor-pointer"
                  >
                    Enregistrer les tarifs
                  </button>
                </form>
              </div>
            )}

            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 print:hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h3 className="font-bold text-base text-[#0f294a]">
                  Suivi en direct des élèves inscrits ({filteredAccountingStudents.length})
                </h3>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={cycleFilter}
                    onChange={(e) => setCycleFilter(e.target.value as 'ALL' | 'PRIMAIRE' | 'SECONDAIRE')}
                    className="border rounded-lg px-3 py-1.5 text-xs font-bold"
                  >
                    <option value="ALL">Tous les cycles (Primaire + Secondaire)</option>
                    <option value="PRIMAIRE">Cycle Primaire uniquement</option>
                    <option value="SECONDAIRE">Cycle Secondaire uniquement</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Rechercher nom, famille, matricule..."
                    value={searchAccounting}
                    onChange={(e) => setSearchAccounting(e.target.value)}
                    className="border rounded-lg px-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 uppercase border-b">
                      <th className="p-2">Matricule</th>
                      <th className="p-2">Élève</th>
                      <th className="p-2">Cycle / Classe</th>
                      <th className="p-2 text-right">Tarif Brut</th>
                      <th className="p-2 text-right">Réduction</th>
                      <th className="p-2 text-right">Net à Payer</th>
                      <th className="p-2 text-right">Payé</th>
                      <th className="p-2 text-right">Reste</th>
                      <th className="p-2 text-center">Action / Reçu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredAccountingStudents.map((st) => {
                      const lastPayment =
                        st.payments && st.payments.length > 0 ? st.payments[st.payments.length - 1] : null;
                      return (
                        <tr key={st.id} className="hover:bg-slate-50">
                          <td className="p-2 font-mono">{st.matricule}</td>
                          <td className="p-2">
                            <strong className="text-[#0f294a] block">
                              {st.lastName} {st.firstName}
                            </strong>
                            {st.discountAmount > 0 && (
                              <span className="text-[10px] text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded font-semibold">
                                {st.discountReason} {st.discountFamily ? `• ${st.discountFamily}` : ''}
                              </span>
                            )}
                          </td>
                          <td className="p-2">
                            <span className="px-2 py-0.5 rounded bg-slate-200 font-semibold mr-1">{st.cycle}</span>
                            {st.className}
                          </td>
                          <td className="p-2 text-right text-slate-500">{st.grossDue.toLocaleString()} F</td>
                          <td className="p-2 text-right font-bold text-amber-700">
                            {st.discountAmount > 0 ? `-${st.discountAmount.toLocaleString()} F` : '0 F'}
                          </td>
                          <td className="p-2 text-right font-semibold">{st.due.toLocaleString()} F</td>
                          <td className="p-2 text-right font-bold text-emerald-700">
                            {st.paid.toLocaleString()} F
                          </td>
                          <td className="p-2 text-right font-bold text-red-600">
                            {st.remaining.toLocaleString()} F
                          </td>
                          <td className="p-2 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {st.remaining === 0 && st.due >= 0 ? (
                                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                                  SOLDÉ
                                </span>
                              ) : (
                                <button
                                  onClick={() => setPayStudentId(st.id)}
                                  className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold cursor-pointer hover:bg-amber-200"
                                >
                                  Encaisser
                                </button>
                              )}
                              {lastPayment && (
                                <button
                                  onClick={() =>
                                    setPrintedReceipt({
                                      ...lastPayment,
                                      student: {
                                        lastName: st.lastName,
                                        firstName: st.firstName,
                                        matricule: st.matricule,
                                        class: { name: st.className },
                                      },
                                      discountAmount: st.discountAmount,
                                      discountReason: st.discountReason,
                                      totalDue: st.due,
                                      totalPaidAfter: st.paid,
                                      remainingAfter: st.remaining,
                                    })
                                  }
                                  title="Afficher / Télécharger le dernier reçu (2 coupons A4)"
                                  className="px-2 py-0.5 rounded bg-slate-200 hover:bg-slate-300 text-[#0f294a] font-bold cursor-pointer"
                                >
                                  Reçu
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ONGLET 5 : FRAIS GÉNÉRAUX */}
        {activeTab === 'fraisGeneraux' && canAccessAccounting && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
              <h3 className="font-bold text-lg text-[#0f294a] mb-4 flex items-center gap-2">
                <Receipt className="w-5 h-5 text-red-600" /> Enregistrer un Frais Général ({selectedYear})
              </h3>
              <form onSubmit={handleRecordExpense} className="space-y-3 text-sm">
                <div>
                  <label className="block font-semibold mb-1">Catégorie de dépense *</label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value)}
                    className="w-full border rounded-lg px-3 py-2"
                  >
                    <option value="SALAIRES & VACATIONS">Salaires &amp; Vacations Enseignants</option>
                    <option value="FOURNITURES & PEDAGOGIE">Fournitures, Craies &amp; Imprimerie</option>
                    <option value="EAU & ELECTRICITE">Eau &amp; Électricité (SBEE / SONEB)</option>
                    <option value="ENTRETIEN & REPARATIONS">Entretien &amp; Réparations Bâtiments</option>
                    <option value="ADMINISTRATION & DIVERS">Administration &amp; Frais Divers</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Libellé exact *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Achat cartons de craies"
                    value={expLabel}
                    onChange={(e) => setExpLabel(e.target.value)}
                    className="w-full border rounded-lg px-3 py-2"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Montant (FCFA) *</label>
                    <input
                      type="number"
                      required
                      min="1"
                      value={expAmount}
                      onChange={(e) => setExpAmount(e.target.value)}
                      className="w-full border rounded-lg px-3 py-2 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Date *</label>
                    <input
                      type="date"
                      required
                      value={expDate}
                      onChange={(e) => setExpDate(e.target.value)}
                      className="w-full border rounded-lg px-3 py-2"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Bénéficiaire</label>
                    <input
                      type="text"
                      value={expBeneficiary}
                      onChange={(e) => setExpBeneficiary(e.target.value)}
                      className="w-full border rounded-lg px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Mode règlement</label>
                    <select
                      value={expMethod}
                      onChange={(e) => setExpMethod(e.target.value)}
                      className="w-full border rounded-lg px-3 py-2"
                    >
                      <option value="ESPECES">Espèces</option>
                      <option value="MOBILE_MONEY">Mobile Money</option>
                      <option value="CHEQUE_VIREMENT">Chèque / Virement</option>
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full bg-[#0f294a] hover:bg-[#183d6d] text-white font-bold py-2.5 rounded-lg cursor-pointer"
                >
                  Enregistrer la dépense
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 bg-white p-6 rounded-xl shadow-sm border border-slate-200">
              <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
                <h3 className="font-bold text-base text-[#0f294a]">
                  Journal des Frais Généraux ({selectedYear})
                </h3>
                <div className="text-sm font-extrabold text-red-700 bg-red-50 px-3 py-1 rounded-lg">
                  Total Frais Généraux : {statsSummary.totalExpenses.toLocaleString()} FCFA
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 uppercase border-b">
                      <th className="p-2">Date</th>
                      <th className="p-2">Catégorie</th>
                      <th className="p-2">Libellé</th>
                      <th className="p-2">Bénéficiaire</th>
                      <th className="p-2 text-right">Montant</th>
                      <th className="p-2 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {(accountingData?.expenses || []).map((exp) => (
                      <tr key={exp.id}>
                        <td className="p-2 whitespace-nowrap">
                          {new Date(exp.expenseDate).toLocaleDateString('fr-FR')}
                        </td>
                        <td className="p-2 font-semibold">{exp.category}</td>
                        <td className="p-2">{exp.label}</td>
                        <td className="p-2 text-slate-500">{exp.beneficiary || '-'}</td>
                        <td className="p-2 text-right font-bold text-red-600">
                          {exp.amount.toLocaleString()} F
                        </td>
                        <td className="p-2 text-center">
                          <button
                            onClick={() => handleDeleteExpense(exp.id)}
                            className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ONGLET 6 : STATISTIQUES & EFFECTIFS */}
        {activeTab === 'stats' && (
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <h3 className="font-extrabold text-lg text-[#0f294a]">
                Tableau de Statistiques d&apos;Effectifs, Réductions &amp; Trésorerie — Année {selectedYear}
              </h3>
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 bg-[#0f294a] text-white text-xs font-bold px-3 py-2 rounded-lg cursor-pointer print:hidden"
              >
                <Printer className="w-4 h-4 text-amber-400" /> Imprimer le bilan
              </button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <p className="text-xs font-bold text-slate-500 uppercase">Effectif Total École</p>
                <p className="text-2xl font-extrabold text-[#0f294a] mt-1">{statsSummary.totalStudents} élèves</p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {statsSummary.boysCount} Garçons • {statsSummary.girlsCount} Filles
                </p>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <p className="text-xs font-bold text-blue-700 uppercase">Cycle Primaire</p>
                <p className="text-2xl font-extrabold text-blue-900 mt-1">
                  {statsSummary.primaireStudents} élèves
                </p>
                <p className="text-[11px] text-slate-500 mt-1">Maternelle / CI au CM2</p>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <p className="text-xs font-bold text-amber-700 uppercase">Cycle Secondaire</p>
                <p className="text-2xl font-extrabold text-amber-900 mt-1">
                  {statsSummary.secondaireStudents} élèves
                </p>
                <p className="text-[11px] text-slate-500 mt-1">6ème à la Terminale</p>
              </div>
              <div className="bg-white p-4 rounded-xl border border-amber-300 bg-amber-50/30 shadow-sm">
                <p className="text-xs font-bold text-amber-800 uppercase">Réductions Accordées</p>
                <p className="text-xl font-extrabold text-amber-700 mt-1">
                  -{statsSummary.totalDiscounts.toLocaleString()} F
                </p>
                <p className="text-[11px] text-slate-600 mt-1">
                  {statsSummary.discountedStudentsCount} élève(s) (Familles / Anticipée)
                </p>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <p className="text-xs font-bold text-emerald-700 uppercase">Solde Net en Caisse</p>
                <p className="text-xl font-extrabold text-emerald-800 mt-1">
                  {statsSummary.netBalance.toLocaleString()} F
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Recettes ({statsSummary.totalCollectedRevenue.toLocaleString()} F) - Frais (
                  {statsSummary.totalExpenses.toLocaleString()} F)
                </p>
              </div>
            </div>

            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
              <h4 className="font-bold text-sm text-[#0f294a] mb-3 uppercase">
                Répartition détaillée des effectifs, réductions et encaissements par classe ({selectedYear})
              </h4>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 uppercase border-b">
                    <th className="p-2">Cycle</th>
                    <th className="p-2">Classe</th>
                    <th className="p-2 text-center">Garçons</th>
                    <th className="p-2 text-center">Filles</th>
                    <th className="p-2 text-center">Effectif</th>
                    <th className="p-2 text-right">Attendu Brut</th>
                    <th className="p-2 text-right">Réductions</th>
                    <th className="p-2 text-right">Attendu Net</th>
                    <th className="p-2 text-right">Encaissé</th>
                    <th className="p-2 text-right">Reste</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {computedClassStats.map((row) => (
                    <tr key={row.id}>
                      <td className="p-2 font-semibold">{row.cycle}</td>
                      <td className="p-2 font-bold text-[#0f294a]">{row.name}</td>
                      <td className="p-2 text-center">{row.boys}</td>
                      <td className="p-2 text-center">{row.girls}</td>
                      <td className="p-2 text-center font-extrabold">{row.studentCount}</td>
                      <td className="p-2 text-right text-slate-500">{row.grossExpected.toLocaleString()} F</td>
                      <td className="p-2 text-right font-bold text-amber-700">
                        -{row.discounts.toLocaleString()} F
                      </td>
                      <td className="p-2 text-right font-semibold">{row.expected.toLocaleString()} F</td>
                      <td className="p-2 text-right font-bold text-emerald-700">
                        {row.collected.toLocaleString()} F
                      </td>
                      <td className="p-2 text-right font-bold text-red-600">
                        {row.remaining.toLocaleString()} F
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {statsSummary.discountedStudentsCount > 0 && (
              <div className="bg-white p-6 rounded-xl border border-amber-200 shadow-sm overflow-x-auto">
                <h4 className="font-bold text-sm text-amber-900 mb-3 uppercase">
                  Détail nominatif des réductions accordées ({statsSummary.discountedStudentsCount} élèves)
                </h4>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-amber-50 uppercase border-b border-amber-200">
                      <th className="p-2">Matricule</th>
                      <th className="p-2">Élève</th>
                      <th className="p-2">Classe</th>
                      <th className="p-2">Motif Réduction</th>
                      <th className="p-2">Famille / Détail</th>
                      <th className="p-2 text-right">Montant Réduction</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {allAccountingStudents
                      .filter((s) => s.discountAmount > 0)
                      .map((s) => (
                        <tr key={s.id}>
                          <td className="p-2 font-mono">{s.matricule}</td>
                          <td className="p-2 font-bold text-[#0f294a]">
                            {s.lastName} {s.firstName}
                          </td>
                          <td className="p-2">{s.className}</td>
                          <td className="p-2 font-semibold text-amber-800">{s.discountReason}</td>
                          <td className="p-2 text-slate-600">{s.discountFamily || '-'}</td>
                          <td className="p-2 text-right font-extrabold text-amber-700">
                            -{s.discountAmount.toLocaleString()} F
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ONGLET 7 : ÉQUIPE, ENSEIGNANTS & FERMETURE / DATE LIMITE D'ACCÈS */}
        {activeTab === 'staff' && isDirection && (
          <div className="space-y-6">
            <div className="bg-white p-5 rounded-xl shadow-sm border-2 border-[#0f294a]/20">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2">
                  <Clock className="w-5 h-5 text-amber-600" />
                  <div>
                    <h3 className="font-extrabold text-sm md:text-base text-[#0f294a]">
                      Contrôle d&apos;accès des Enseignants (Fermeture / Date limite de saisie)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Lorsque la plateforme est fermée ou que la date limite est dépassée, aucun enseignant ne peut se
                      connecter même avec ses identifiants.
                    </p>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                    isTeacherAccessBlocked(teacherAccessCtrl)
                      ? 'bg-red-100 text-red-700 border border-red-300'
                      : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                  }`}
                >
                  {isTeacherAccessBlocked(teacherAccessCtrl)
                    ? 'ACCÈS ENSEIGNANTS FERMÉ'
                    : 'ACCÈS ENSEIGNANTS OUVERT'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Date et heure limite automatique (optionnel)
                  </label>
                  <input
                    type="datetime-local"
                    value={deadlineInput}
                    onChange={(e) => setDeadlineInput(e.target.value)}
                    className="w-full border rounded-lg px-3 py-2 font-semibold text-[#0f294a]"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleSaveTeacherAccessControl(false, deadlineInput)}
                    className="flex-1 bg-[#0f294a] hover:bg-[#183d6d] text-white font-bold py-2 px-3 rounded-lg cursor-pointer"
                  >
                    Appliquer la date limite
                  </button>
                  {deadlineInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setDeadlineInput('');
                        handleSaveTeacherAccessControl(false, '');
                      }}
                      className="px-3 py-2 border rounded-lg font-semibold cursor-pointer"
                    >
                      Effacer
                    </button>
                  )}
                </div>
                <div>
                  {teacherAccessCtrl.isClosed ? (
                    <button
                      type="button"
                      onClick={() => handleSaveTeacherAccessControl(false, deadlineInput)}
                      className="w-full inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-2 px-4 rounded-lg cursor-pointer"
                    >
                      <Unlock className="w-4 h-4" /> Rouvrir l&apos;accès aux enseignants
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSaveTeacherAccessControl(true, deadlineInput)}
                      className="w-full inline-flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 text-white font-extrabold py-2 px-4 rounded-lg cursor-pointer"
                    >
                      <Lock className="w-4 h-4" /> Fermer immédiatement aux enseignants
                    </button>
                  )}
                </div>
              </div>
            </div>

            {assigningTeacher && (
              <div className="bg-white p-6 rounded-xl shadow-md border-2 border-amber-400">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-bold text-base text-[#0f294a] flex items-center gap-2">
                    <Sliders className="w-5 h-5 text-amber-600" />
                    Attribuer les classes et matières de : {assigningTeacher.fullName}
                  </h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-h-80 overflow-y-auto p-2 border rounded-lg bg-slate-50 text-xs">
                  {classes.map((cls) => (
                    <div key={cls.id} className="bg-white p-3 rounded-lg border border-slate-200">
                      <p className="font-extrabold text-[#0f294a] mb-2 border-b pb-1">
                        [{cls.cycle || 'SECONDAIRE'}] {cls.name}
                      </p>
                      <div className="space-y-1">
                        {cls.subjects.map((subj) => {
                          const checked = selectedSubjectIds.includes(subj.id);
                          return (
                            <label key={subj.id} className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedSubjectIds((prev) => [...prev, subj.id]);
                                  } else {
                                    setSelectedSubjectIds((prev) => prev.filter((id) => id !== subj.id));
                                  }
                                }}
                              />
                              <span>{subj.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-4 flex justify-end gap-2">
                  <button
                    onClick={() => setAssigningTeacher(null)}
                    className="px-4 py-2 border rounded-lg text-xs font-bold cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    onClick={handleSaveTeacherAssignments}
                    className="px-4 py-2 bg-[#0f294a] text-white rounded-lg text-xs font-bold cursor-pointer"
                  >
                    Enregistrer les classes &amp; matières
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <h3 className="font-bold text-lg text-[#0f294a] mb-4 flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-amber-500" />
                  {editingStaffId
                    ? `Modifier les accès de : ${staffName}`
                    : 'Inscrire un Enseignant (Primaire / Secondaire) ou Personnel'}
                </h3>
                <form onSubmit={handleCreateOrUpdateStaff} className="space-y-4 text-sm">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Rôle *</label>
                      <select
                        value={staffRole}
                        onChange={(e) =>
                          setStaffRole(e.target.value as 'TEACHER' | 'SECRETARY' | 'ACCOUNTANT' | 'ADMIN')
                        }
                        className="w-full border rounded-lg px-3 py-2"
                      >
                        <option value="TEACHER">Enseignant (Saisie Notes)</option>
                        <option value="SECRETARY">Secrétariat (Inscriptions)</option>
                        <option value="ACCOUNTANT">Comptable (frmInscription &amp; Frais)</option>
                        <option value="ADMIN">Directeur / Censeur</option>
                      </select>
                    </div>
                    {staffRole === 'TEACHER' && (
                      <div>
                        <label className="block font-semibold mb-1">Cycle d&apos;enseignement *</label>
                        <select
                          value={staffTeacherCycle}
                          onChange={(e) => setStaffTeacherCycle(e.target.value as 'PRIMAIRE' | 'SECONDAIRE')}
                          className="w-full border border-amber-400 bg-amber-50/40 font-bold text-[#0f294a] rounded-lg px-3 py-2"
                        >
                          <option value="PRIMAIRE">Cycle PRIMAIRE (CI - CM2)</option>
                          <option value="SECONDAIRE">Cycle SECONDAIRE (6ème - Tle)</option>
                        </select>
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Nom &amp; Prénoms *</label>
                    <input
                      type="text"
                      required
                      placeholder="Ex: Eliane AKPO (Français 6ème)"
                      value={staffName}
                      onChange={(e) => setStaffName(e.target.value)}
                      className="w-full border rounded-lg px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Email de connexion *</label>
                    <input
                      type="email"
                      required
                      placeholder="ex: nom@csbphiladelphia.bj"
                      value={staffEmail}
                      onChange={(e) => setStaffEmail(e.target.value)}
                      className="w-full border rounded-lg px-3 py-2"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">
                        {editingStaffId ? 'Nouveau mot de passe (optionnel)' : 'Mot de passe *'}
                      </label>
                      <input
                        type="text"
                        required={!editingStaffId}
                        placeholder={editingStaffId ? 'Laisser vide pour garder' : 'Définir mot de passe'}
                        value={staffPassword}
                        onChange={(e) => setStaffPassword(e.target.value)}
                        className="w-full border rounded-lg px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Téléphone</label>
                      <input
                        type="text"
                        placeholder="Ex: 0169894149"
                        value={staffPhone}
                        onChange={(e) => setStaffPhone(e.target.value)}
                        className="w-full border rounded-lg px-3 py-2"
                      />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="flex-1 bg-[#0f294a] hover:bg-[#183d6d] text-white font-bold py-2.5 rounded-lg cursor-pointer"
                    >
                      {editingStaffId ? 'Enregistrer les modifications' : "Créer l'accès de travail"}
                    </button>
                    {editingStaffId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingStaffId(null);
                          setStaffName('');
                          setStaffEmail('');
                          setStaffPassword('');
                          setStaffPhone('');
                        }}
                        className="px-4 py-2.5 border rounded-lg font-semibold cursor-pointer"
                      >
                        Annuler
                      </button>
                    )}
                  </div>
                </form>
              </div>

              <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h3 className="font-bold text-base text-[#0f294a] flex items-center gap-2">
                    <Users className="w-5 h-5 text-[#0f294a]" /> Personnel &amp; Enseignants (
                    {filteredStaffList.length})
                  </h3>
                  <select
                    value={staffFilter}
                    onChange={(e) =>
                      setStaffFilter(e.target.value as 'ALL' | 'PRIMAIRE' | 'SECONDAIRE' | 'ADMIN')
                    }
                    className="border rounded-lg px-2.5 py-1 text-xs font-bold text-[#0f294a]"
                  >
                    <option value="ALL">Tous ({staffList.length})</option>
                    <option value="PRIMAIRE">Enseignants Primaire</option>
                    <option value="SECONDAIRE">Enseignants Secondaire</option>
                    <option value="ADMIN">Direction / Secrétariat / Compta</option>
                  </select>
                </div>

                <ul className="divide-y text-sm max-h-[500px] overflow-y-auto">
                  {filteredStaffList.map((member) => (
                    <li key={member.id} className="py-3 flex justify-between items-start gap-2">
                      <div>
                        <strong className="block text-[#0f294a]">{member.fullName}</strong>
                        <span className="text-xs text-slate-500 block">
                          {member.email} {member.phone ? `• ${member.phone}` : ''} •{' '}
                          <span className="font-bold text-amber-700">{member.role}</span>
                        </span>
                        {member.role === 'TEACHER' && (
                          <span className="text-[11px] text-emerald-700 font-semibold">
                            {(member.subjectsTaught || []).length} matière(s) attribuée(s)
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {member.role === 'TEACHER' && (
                          <button
                            onClick={() => openAssignClassesModal(member)}
                            title="Attribuer ses classes et matières"
                            className="px-2 py-1 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded text-xs font-bold cursor-pointer"
                          >
                            Classes
                          </button>
                        )}
                        <button
                          onClick={() => startEditStaff(member)}
                          title="Modifier coordonnées / mot de passe"
                          className="p-1.5 text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {user.role === 'SUPER_ADMIN' && member.id !== user.id && (
                          <button
                            onClick={() => handleDeleteStaff(member)}
                            title="Supprimer cet accès"
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
