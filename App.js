import 'react-native-url-polyfill/auto';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable,
  SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, View
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const URL = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
const ANON = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';
const supabase = URL && ANON ? createClient(URL, ANON, {
  auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false }
}) : null;

const SEED = [
  { id: 'seed-1', title: 'Write a helpful app review', category: 'Writing', description: 'Try a sample app and write a clear, respectful review with three useful suggestions. Do not include private information.', reward_points: 120, estimated_minutes: 20, status: 'published' },
  { id: 'seed-2', title: 'Create an original social banner', category: 'Design', description: 'Create a fresh square banner for a fictional community event. Submit your own original design and a short explanation.', reward_points: 180, estimated_minutes: 35, status: 'published' },
  { id: 'seed-3', title: 'Prepare a simple QA checklist', category: 'Testing', description: 'Write a checklist of ten usability checks for a basic mobile app screen. Do not test or access accounts that are not yours.', reward_points: 150, estimated_minutes: 25, status: 'published' },
  { id: 'seed-4', title: 'Write a product description', category: 'Writing', description: 'Write a concise, original product description for a fictional reusable water bottle. Keep claims realistic.', reward_points: 100, estimated_minutes: 15, status: 'published' }
];
const KEYS = { tasks: 'eg.tasks.v1', subs: 'eg.submissions.v1', points: 'eg.points.v1' };

export default function App() {
  const [mode, setMode] = useState('auth');
  const [user, setUser] = useState(null);
  const [role, setRole] = useState('member');
  const [screen, setScreen] = useState('Home');
  const [tasks, setTasks] = useState(SEED);
  const [submissions, setSubmissions] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [selected, setSelected] = useState(null);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [isSignup, setIsSignup] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDescription, setTaskDescription] = useState('');
  const [taskCategory, setTaskCategory] = useState('Writing');
  const [taskPoints, setTaskPoints] = useState('100');
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [taskStatus, setTaskStatus] = useState('published');
  const [proof, setProof] = useState('');
  const [busy, setBusy] = useState(false);

  const points = useMemo(() => ledger.reduce((sum, item) => sum + Number(item.points || 0), 0), [ledger]);
  const isPreview = mode === 'preview';

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) enterBackend(data.session.user);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) enterBackend(session.user);
      else if (mode === 'backend') { setUser(null); setMode('auth'); }
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  async function enterBackend(authUser) {
    setMode('backend');
    setUser(authUser);
    await hydrateBackend(authUser);
  }

  async function hydrateBackend(authUser) {
    const [profile, taskRows, subRows, pointRows] = await Promise.all([
      supabase.from('profiles').select('role, display_name').eq('id', authUser.id).maybeSingle(),
      supabase.from('tasks').select('*').order('created_at', { ascending: false }),
      supabase.from('submissions').select('id, task_id, status, proof_text, created_at, tasks(title)').eq('user_id', authUser.id).order('created_at', { ascending: false }),
      supabase.from('points_ledger').select('points, reason, created_at').eq('user_id', authUser.id).order('created_at', { ascending: false })
    ]);
    if (profile.data?.role) setRole(profile.data.role);
    if (taskRows.data) setTasks(taskRows.data);
    if (subRows.data) setSubmissions(subRows.data);
    if (pointRows.data) setLedger(pointRows.data);
  }

  async function localLoad() {
    const [t, s, p] = await Promise.all([
      AsyncStorage.getItem(KEYS.tasks), AsyncStorage.getItem(KEYS.subs), AsyncStorage.getItem(KEYS.points)
    ]);
    setTasks(t ? JSON.parse(t) : SEED);
    setSubmissions(s ? JSON.parse(s) : []);
    setLedger(p ? JSON.parse(p) : []);
  }

  async function previewLogin() {
    setMode('preview');
    setRole('admin');
    setUser({ email: 'preview@earnguftin.local', id: 'preview-user', user_metadata: { display_name: 'Preview Member' } });
    await localLoad();
    setScreen('Home');
  }

  async function authenticate() {
    if (!authEmail.trim() || authPassword.length < 8) {
      Alert.alert('Check your details', 'Enter an email and a password with at least 8 characters.');
      return;
    }
    if (!supabase) {
      Alert.alert('Backend not connected', 'Use Preview mode to explore the interface. Connect a Supabase project to create real accounts.');
      return;
    }
    setBusy(true);
    try {
      const result = isSignup
        ? await supabase.auth.signUp({ email: authEmail.trim(), password: authPassword })
        : await supabase.auth.signInWithPassword({ email: authEmail.trim(), password: authPassword });
      if (result.error) throw result.error;
      if (isSignup && !result.data.session) Alert.alert('Check your email', 'Confirm your email address, then sign in.');
      else if (result.data.user) await enterBackend(result.data.user);
    } catch (e) { Alert.alert('Account error', e.message || 'Please try again.'); }
    finally { setBusy(false); }
  }

  async function saveLocal(key, value) { await AsyncStorage.setItem(key, JSON.stringify(value)); }

  function openCreateTask() {
    setEditingTaskId(null);
    setTaskTitle('');
    setTaskDescription('');
    setTaskCategory('Writing');
    setTaskPoints('100');
    setTaskStatus('published');
    setScreen('Create task');
  }

  function openEditTask(task) {
    setEditingTaskId(task.id);
    setTaskTitle(task.title || '');
    setTaskDescription(task.description || '');
    setTaskCategory(task.category || 'General');
    setTaskPoints(String(task.reward_points || 100));
    setTaskStatus(task.status || 'published');
    setScreen('Create task');
  }

  function cycleTaskStatus() {
    const options = ['published', 'paused', 'closed'];
    setTaskStatus(options[(options.indexOf(taskStatus) + 1) % options.length]);
  }

  async function createTask() {
    if (role !== 'admin') return Alert.alert('Admin access required', 'Only the owner/admin can manage tasks.');
    const reward = Math.max(1, Math.min(10000, parseInt(taskPoints, 10) || 100));
    if (taskTitle.trim().length < 4 || taskDescription.trim().length < 12) {
      return Alert.alert('Add task details', 'Use a title with at least 4 characters and instructions with at least 12 characters.');
    }
    setBusy(true);
    try {
      const payload = {
        title: taskTitle.trim(), description: taskDescription.trim(), category: taskCategory.trim() || 'General',
        reward_points: reward, estimated_minutes: 30, status: taskStatus
      };
      if (mode === 'backend') {
        const result = editingTaskId
          ? await supabase.from('tasks').update(payload).eq('id', editingTaskId).select('id').maybeSingle()
          : await supabase.from('tasks').insert({ ...payload, created_by: user.id }).select('id').single();
        if (result.error) throw result.error;
        if (!result.data) throw new Error('No task was changed. Confirm the owner/admin account is active.');
        await hydrateBackend(user);
      } else {
        const next = editingTaskId
          ? tasks.map(t => t.id === editingTaskId ? { ...t, ...payload } : t)
          : [{ id: String(Date.now()), ...payload }, ...tasks];
        setTasks(next);
        await saveLocal(KEYS.tasks, next);
      }
      const wasEditing = Boolean(editingTaskId);
      setTaskTitle(''); setTaskDescription(''); setTaskPoints('100');
      setEditingTaskId(null); setTaskStatus('published');
      setScreen('Manage tasks');
      Alert.alert(wasEditing ? 'Task updated' : 'Task created', 'Task details and reward points have been saved.');
    } catch (e) { Alert.alert('Could not save task', e.message || 'Check admin access and try again.'); }
    finally { setBusy(false); }
  }

  async function submitWork() {
    if (!selected) return;
    if (proof.trim().length < 12) return Alert.alert('Add your work', 'Please add at least a short description or a link to your completed work.');
    setBusy(true);
    try {
      if (mode === 'backend') {
        const { error } = await supabase.from('submissions').insert({ task_id: selected.id, user_id: user.id, proof_text: proof.trim() });
        if (error) throw error;
        await hydrateBackend(user);
      } else {
        const next = [{ id: String(Date.now()), task_id: selected.id, task_title: selected.title, status: 'pending', proof_text: proof.trim(), created_at: new Date().toISOString() }, ...submissions];
        setSubmissions(next); await saveLocal(KEYS.subs, next);
      }
      setProof(''); setSelected(null); setScreen('My Work');
      Alert.alert('Submitted for review', 'Your work is marked as pending. Points are not added until a reviewer approves it.');
    } catch (e) { Alert.alert('Submission failed', e.message || 'Please try again.'); }
    finally { setBusy(false); }
  }

  async function reviewSubmission(item, approve) {
    try {
      if (mode === 'backend') {
        const { error } = await supabase.rpc('review_earn_submission', { p_submission_id: item.id, p_approve: approve, p_note: null });
        if (error) throw error;
        const { data } = await supabase.from('submissions').select('id, task_id, user_id, status, proof_text, created_at, tasks(title)').eq('status', 'pending').order('created_at', { ascending: true });
        setSubmissions(data || []);
      } else {
        const nextSubs = submissions.map(s => s.id === item.id ? { ...s, status: approve ? 'approved' : 'rejected' } : s);
        setSubmissions(nextSubs); await saveLocal(KEYS.subs, nextSubs);
        if (approve) {
          const task = tasks.find(t => t.id === item.task_id);
          const nextLedger = [{ id: String(Date.now()), points: task?.reward_points || 0, reason: 'Approved demo task', created_at: new Date().toISOString() }, ...ledger];
          setLedger(nextLedger); await saveLocal(KEYS.points, nextLedger);
        }
      }
      Alert.alert('Review saved', approve ? 'Approved. Points have been added in this mode.' : 'Submission rejected with no points credited.');
    } catch (e) { Alert.alert('Review failed', e.message || 'Please try again.'); }
  }

  async function loadReviewQueue() {
    if (mode === 'preview') { setScreen('Review'); return; }
    const { data, error } = await supabase.from('submissions').select('id, task_id, user_id, status, proof_text, created_at, tasks(title)').eq('status', 'pending').order('created_at', { ascending: true });
    if (error) return Alert.alert('Could not load queue', error.message);
    setSubmissions(data || []); setScreen('Review');
  }

  async function signOut() {
    if (mode === 'backend') await supabase.auth.signOut();
    setMode('auth'); setUser(null); setRole('member'); setScreen('Home');
  }

  const pendingCount = submissions.filter(s => s.status === 'pending').length;
  const titleFor = screen === 'Home' ? 'Good work starts here' : screen;
  const tabItems = ['Home', 'Tasks', 'My Work', 'Wallet', 'Profile'];

  if (mode === 'auth') return (
    <SafeAreaView style={styles.authPage}>
      <StatusBar barStyle="light-content" backgroundColor={C.green} />
      <View style={styles.authHero}>
        <View style={styles.logo}><Text style={styles.logoText}>EG</Text></View>
        <Text style={styles.brand}>Earn Guftin</Text>
        <Text style={styles.tagline}>Small skills. Real progress.</Text>
        <View style={styles.heroOrb} />
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.authCard}>
        <Text style={styles.h2}>{isSignup ? 'Create your account' : 'Welcome back'}</Text>
        <Text style={styles.muted}>Build skills, complete tasks and track reviewed points.</Text>
        <TextInput style={styles.input} placeholder="Email address" placeholderTextColor={C.muted} autoCapitalize="none" keyboardType="email-address" value={authEmail} onChangeText={setAuthEmail} />
        <TextInput style={styles.input} placeholder="Password (8+ characters)" placeholderTextColor={C.muted} secureTextEntry value={authPassword} onChangeText={setAuthPassword} />
        <PrimaryButton title={busy ? 'Please wait…' : isSignup ? 'Create account' : 'Sign in'} onPress={authenticate} disabled={busy} />
        <Pressable onPress={() => setIsSignup(!isSignup)} style={styles.linkButton}><Text style={styles.linkText}>{isSignup ? 'Already have an account? Sign in' : 'New here? Create an account'}</Text></Pressable>
        <View style={styles.separator}><View style={styles.line} /><Text style={styles.mutedSmall}>OR EXPLORE FIRST</Text><View style={styles.line} /></View>
        <SecondaryButton title="Open preview mode" onPress={previewLogin} />
        <Text style={styles.tinyCenter}>{supabase ? 'Secure account service connected' : 'Preview only · Connect Supabase for real accounts and shared data'}</Text>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );

  return (
    <SafeAreaView style={styles.page}>
      <StatusBar barStyle="light-content" backgroundColor={C.green} />
      <View style={styles.topbar}>
        <View><Text style={styles.topEyebrow}>EARN GUFTIN</Text><Text style={styles.topTitle}>{titleFor}</Text></View>
        <View style={styles.avatar}><Text style={styles.avatarText}>{(user?.email || 'G').slice(0,1).toUpperCase()}</Text></View>
      </View>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {isPreview && <View style={styles.previewNotice}><Text style={styles.previewText}>PREVIEW MODE · Points have no cash value</Text></View>}
        {screen === 'Home' && <>
          <View style={styles.welcomeCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.welcomeOver}>YOUR NEXT STEP</Text>
              <Text style={styles.welcomeTitle}>Turn your skills into progress.</Text>
              <Text style={styles.welcomeSub}>Choose a task, do your best work, then submit it for review.</Text>
              <Pressable style={styles.whitePill} onPress={() => setScreen('Tasks')}><Text style={styles.whitePillText}>Explore tasks  →</Text></Pressable>
            </View>
            <Text style={styles.welcomeArt}>✦</Text>
          </View>
          <View style={styles.statRow}>
            <Stat label="Available tasks" value={String(tasks.length)} icon="▣" />
            <Stat label="My points" value={String(points)} icon="✧" />
          </View>
          <Section title="Picked for you" action="See all" onAction={() => setScreen('Tasks')} />
          {tasks.slice(0,3).map(task => <TaskCard key={task.id} task={task} onPress={() => { setSelected(task); setScreen('Task detail'); }} />)}
          {role === 'admin' && <Pressable style={styles.adminBanner} onPress={() => setScreen('Manage tasks')}><Text style={styles.adminTitle}>✦ Owner workspace</Text><Text style={styles.adminSub}>Manage tasks and reward points · {pendingCount} reviews waiting</Text></Pressable>}
        </>}
        {screen === 'Tasks' && <>
          <Section title="Explore tasks" subtitle="Choose work that matches your skills." />
          {role === 'admin' && <><PrimaryButton title="+ Create a task" onPress={openCreateTask} /><SecondaryButton title="Manage tasks and points" onPress={() => setScreen('Manage tasks')} /></>}
          {tasks.map(task => <TaskCard key={task.id} task={task} onPress={() => { setSelected(task); setScreen('Task detail'); }} />)}
          {tasks.length === 0 && <Empty title="No tasks yet" text="New tasks will appear here when published." />}
        </>}
        {screen === 'Task detail' && selected && <>
          <Pressable onPress={() => setScreen('Tasks')}><Text style={styles.back}>← Back to tasks</Text></Pressable>
          <View style={styles.detailCard}>
            <Text style={styles.category}>{selected.category || 'TASK'}</Text>
            <Text style={styles.detailTitle}>{selected.title}</Text>
            <Text style={styles.detailDescription}>{selected.description}</Text>
            <View style={styles.detailMeta}><Text style={styles.reward}>✧ {selected.reward_points} points</Text><Text style={styles.metaText}>◷ {selected.estimated_minutes || 30} min</Text></View>
          </View>
          <Text style={styles.sectionTitle}>Before you start</Text>
          <Text style={styles.bodyCopy}>Submit original work only. A reviewer checks each submission before any points are credited. Never share passwords, one-time codes or private documents.</Text>
          {role === 'admin' ? <PrimaryButton title="Edit task and reward points" onPress={() => openEditTask(selected)} /> : <PrimaryButton title="Start & submit work" onPress={() => setScreen('Submit work')} />}
        </>}
        {screen === 'Submit work' && selected && <>
          <Pressable onPress={() => setScreen('Task detail')}><Text style={styles.back}>← Back to task</Text></Pressable>
          <Text style={styles.sectionTitle}>{selected.title}</Text>
          <Text style={styles.bodyCopy}>Describe what you completed. You can include a public link to your work if appropriate. Do not include private account details.</Text>
          <TextInput style={[styles.input, styles.multiline]} placeholder="Describe your completed work or add a link…" placeholderTextColor={C.muted} multiline value={proof} onChangeText={setProof} />
          <PrimaryButton title={busy ? 'Submitting…' : 'Submit for review'} onPress={submitWork} disabled={busy} />
        </>}
        {screen === 'Manage tasks' && <>
          <Section title="Owner task controls" subtitle="Edit every task, change its reward points, or pause/close it." />
          <PrimaryButton title="+ Add a new task" onPress={openCreateTask} />
          {tasks.map(task => <View key={task.id} style={styles.workCard}>
            <Text style={styles.workTitle}>{task.title}</Text>
            <Text style={styles.mutedSmall}>{task.category || 'General'} · {task.reward_points} reward points · {(task.status || 'published').toUpperCase()}</Text>
            <Text style={styles.proofPreview} numberOfLines={2}>{task.description}</Text>
            <SecondaryButton title="Edit task and points" onPress={() => openEditTask(task)} />
          </View>)}
          {tasks.length === 0 && <Empty title="No tasks yet" text="Create your first task to publish it here." />}
        </>}
        {screen === 'Create task' && <>
          <Pressable onPress={() => setScreen('Manage tasks')}><Text style={styles.back}>← Back to owner controls</Text></Pressable>
          <Text style={styles.sectionTitle}>{editingTaskId ? 'Edit task' : 'Create a task'}</Text>
          <Text style={styles.bodyCopy}>Set the task instructions and choose how many reward points it is worth.</Text>
          <TextInput style={styles.input} placeholder="Task title" placeholderTextColor={C.muted} value={taskTitle} onChangeText={setTaskTitle} />
          <TextInput style={[styles.input, styles.multiline]} placeholder="Instructions and what to submit" placeholderTextColor={C.muted} multiline value={taskDescription} onChangeText={setTaskDescription} />
          <TextInput style={styles.input} placeholder="Category (e.g. Design)" placeholderTextColor={C.muted} value={taskCategory} onChangeText={setTaskCategory} />
          <TextInput style={styles.input} placeholder="Reward points (1–10,000)" placeholderTextColor={C.muted} keyboardType="number-pad" value={taskPoints} onChangeText={setTaskPoints} />
          <Pressable style={styles.taskStatusControl} onPress={cycleTaskStatus}><Text style={styles.taskStatusText}>Task status: {taskStatus.toUpperCase()} · Tap to change</Text></Pressable>
          <PrimaryButton title={busy ? 'Saving…' : editingTaskId ? 'Save task changes' : 'Publish task'} onPress={createTask} disabled={busy} />
        </>}
        {screen === 'My Work' && <>
          <Section title="My submissions" subtitle="Track every task you have submitted." />
          {submissions.filter(s => mode === 'preview' || s.user_id === user?.id).map(s => <View key={s.id} style={styles.workCard}><Text style={styles.workTitle}>{s.task_title || s.tasks?.title || 'Task submission'}</Text><Text style={styles.mutedSmall}>{new Date(s.created_at).toLocaleDateString()}</Text><StatusPill status={s.status} /><Text style={styles.proofPreview} numberOfLines={3}>{s.proof_text}</Text></View>)}
          {submissions.length === 0 && <Empty title="Nothing submitted yet" text="Your submitted work and review updates will appear here." />}
        </>}
        {screen === 'Review' && <>
          <Section title="Review queue" subtitle="Check work fairly before approving points." />
          {submissions.filter(s => s.status === 'pending').map(s => <View key={s.id} style={styles.workCard}><Text style={styles.workTitle}>{s.tasks?.title || s.task_title || 'Task submission'}</Text><Text style={styles.proofPreview}>{s.proof_text}</Text><View style={styles.reviewActions}><SecondaryButton title="Reject" onPress={() => reviewSubmission(s,false)} /><PrimaryButton title="Approve" onPress={() => reviewSubmission(s,true)} /></View></View>)}
          {submissions.filter(s => s.status === 'pending').length === 0 && <Empty title="All caught up" text="There are no submissions waiting for review." />}
        </>}
        {screen === 'Wallet' && <>
          <View style={styles.walletCard}><Text style={styles.walletLabel}>TOTAL REVIEWED POINTS</Text><Text style={styles.walletPoints}>{points.toLocaleString()}</Text><Text style={styles.walletFoot}>Points are not cash and cannot be withdrawn in this demo.</Text></View>
          <Section title="Points history" />
          {ledger.map((item, i) => <View key={item.id || i} style={styles.ledgerRow}><View style={styles.ledgerIcon}><Text>✧</Text></View><View style={{flex:1}}><Text style={styles.workTitle}>{item.reason || 'Approved task'}</Text><Text style={styles.mutedSmall}>{item.created_at ? new Date(item.created_at).toLocaleDateString() : 'Preview'}</Text></View><Text style={styles.ledgerPoints}>+{item.points}</Text></View>)}
          {ledger.length === 0 && <Empty title="Your progress starts here" text="Approved task points will show up in this history." />}
        </>}
        {screen === 'Profile' && <>
          <View style={styles.profileCard}><View style={styles.profileAvatar}><Text style={styles.profileAvatarText}>{(user?.email || 'G').slice(0,1).toUpperCase()}</Text></View><Text style={styles.profileName}>{user?.user_metadata?.display_name || user?.email?.split('@')[0] || 'Preview member'}</Text><Text style={styles.muted}>{user?.email}</Text><Text style={styles.roleChip}>{role === 'admin' ? 'ADMIN' : 'MEMBER'}</Text></View>
          <View style={styles.menuCard}><MenuRow label="My submissions" onPress={() => setScreen('My Work')} /><MenuRow label="Points history" onPress={() => setScreen('Wallet')} />{role === 'admin' && <><MenuRow label="Create a task" onPress={openCreateTask} /><MenuRow label="Manage tasks and points" onPress={() => setScreen('Manage tasks')} /><MenuRow label="Review submissions" onPress={loadReviewQueue} /></>}<MenuRow label="Sign out" danger onPress={signOut} /></View>
          <Text style={styles.tinyCenter}>Earn Guftin · Preview build 1.0</Text>
        </>}
      </ScrollView>
      <View style={styles.tabbar}>
        {tabItems.map((tab, i) => <Pressable key={tab} style={styles.tab} onPress={() => setScreen(tab)}><Text style={[styles.tabIcon, screen === tab && styles.tabActive]}>{['⌂','▦','☷','✧','◉'][i]}</Text><Text style={[styles.tabText, screen === tab && styles.tabTextActive]}>{tab}</Text></Pressable>)}
      </View>
    </SafeAreaView>
  );
}

const C = { green: '#0B3B2E', green2: '#145A43', mint: '#E8F4EC', gold: '#E8BD65', ink: '#172B24', muted: '#7B8B83', paper: '#F5F7F4', white: '#FFFFFF', line: '#E7ECE8', red: '#B94B4B' };
function PrimaryButton({ title, onPress, disabled }) { return <Pressable onPress={onPress} disabled={disabled} style={[styles.primary, disabled && {opacity:0.6}]}><Text style={styles.primaryText}>{title}</Text></Pressable>; }
function SecondaryButton({ title, onPress }) { return <Pressable onPress={onPress} style={styles.secondary}><Text style={styles.secondaryText}>{title}</Text></Pressable>; }
function Section({ title, subtitle, action, onAction }) { return <View style={styles.sectionHead}><View><Text style={styles.sectionTitle}>{title}</Text>{subtitle ? <Text style={styles.muted}>{subtitle}</Text> : null}</View>{action ? <Pressable onPress={onAction}><Text style={styles.linkText}>{action}</Text></Pressable> : null}</View>; }
function Stat({ label, value, icon }) { return <View style={styles.stat}><Text style={styles.statIcon}>{icon}</Text><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View>; }
function TaskCard({ task, onPress }) { return <Pressable onPress={onPress} style={styles.taskCard}><View style={styles.taskTop}><Text style={styles.category}>{task.category || 'TASK'}</Text><Text style={styles.reward}>✧ {task.reward_points} pts</Text></View><Text style={styles.taskTitle}>{task.title}</Text><Text style={styles.taskDesc} numberOfLines={2}>{task.description}</Text><View style={styles.taskBottom}><Text style={styles.metaText}>◷ {task.estimated_minutes || 30} min</Text><Text style={styles.openText}>View task  →</Text></View></Pressable>; }
function StatusPill({ status }) { const label = status === 'approved' ? 'Approved' : status === 'rejected' ? 'Needs changes' : 'Pending review'; return <Text style={[styles.statusPill, status === 'approved' ? styles.statusApproved : status === 'rejected' ? styles.statusRejected : styles.statusPending]}>{label}</Text>; }
function Empty({ title, text }) { return <View style={styles.empty}><Text style={styles.emptyMark}>✦</Text><Text style={styles.emptyTitle}>{title}</Text><Text style={styles.muted}>{text}</Text></View>; }
function MenuRow({ label, onPress, danger }) { return <Pressable onPress={onPress} style={styles.menuRow}><Text style={[styles.menuLabel, danger && {color:C.red}]}>{label}</Text><Text style={styles.menuArrow}>›</Text></Pressable>; }

const styles = StyleSheet.create({
  page:{flex:1,backgroundColor:C.paper}, authPage:{flex:1,backgroundColor:C.green}, authHero:{height:250,alignItems:'center',justifyContent:'center',overflow:'hidden'}, logo:{width:62,height:62,borderRadius:22,backgroundColor:C.gold,alignItems:'center',justifyContent:'center',borderWidth:4,borderColor:'rgba(255,255,255,0.18)'},logoText:{fontSize:21,fontWeight:'900',color:C.green},brand:{fontSize:30,fontWeight:'900',color:C.white,marginTop:13,letterSpacing:-0.8},tagline:{fontSize:14,color:'#C5DDD1',marginTop:5},heroOrb:{position:'absolute',width:220,height:220,borderRadius:110,borderWidth:1,borderColor:'rgba(255,255,255,0.08)',top:-125,right:-50},authCard:{flex:1,backgroundColor:C.paper,borderTopLeftRadius:30,borderTopRightRadius:30,padding:24,paddingTop:28},h2:{fontSize:24,fontWeight:'900',color:C.ink,letterSpacing:-0.5},muted:{fontSize:13,color:C.muted,lineHeight:19,marginTop:4},mutedSmall:{fontSize:11,color:C.muted},input:{backgroundColor:C.white,borderWidth:1,borderColor:C.line,borderRadius:15,paddingHorizontal:16,paddingVertical:14,fontSize:14,color:C.ink,marginTop:13},multiline:{minHeight:125,textAlignVertical:'top',paddingTop:15},primary:{backgroundColor:C.green,borderRadius:15,paddingVertical:15,paddingHorizontal:18,alignItems:'center',justifyContent:'center',marginTop:14,flex:1},primaryText:{color:C.white,fontWeight:'800',fontSize:14},secondary:{borderWidth:1,borderColor:'#B9C9BF',borderRadius:15,paddingVertical:14,paddingHorizontal:16,alignItems:'center',justifyContent:'center',marginTop:10},secondaryText:{color:C.green,fontWeight:'800',fontSize:13},linkButton:{alignItems:'center',padding:15},linkText:{color:C.green2,fontSize:13,fontWeight:'800'},separator:{flexDirection:'row',alignItems:'center',gap:10,marginTop:8,marginBottom:3},line:{height:1,backgroundColor:C.line,flex:1},tinyCenter:{fontSize:10,color:C.muted,textAlign:'center',marginTop:15,lineHeight:15},topbar:{backgroundColor:C.green,paddingHorizontal:21,paddingTop:14,paddingBottom:19,flexDirection:'row',justifyContent:'space-between',alignItems:'center'},topEyebrow:{color:'#A8C9B8',fontSize:9,fontWeight:'900',letterSpacing:2},topTitle:{color:C.white,fontSize:21,fontWeight:'900',marginTop:4,letterSpacing:-0.5},avatar:{width:39,height:39,borderRadius:14,backgroundColor:'#D6E8DB',alignItems:'center',justifyContent:'center'},avatarText:{fontWeight:'900',color:C.green,fontSize:16},content:{padding:18,paddingBottom:28},previewNotice:{backgroundColor:'#FFF3D9',borderRadius:10,padding:9,marginBottom:14},previewText:{fontSize:10,color:'#785A1D',fontWeight:'900',letterSpacing:0.4,textAlign:'center'},welcomeCard:{backgroundColor:C.green2,borderRadius:23,padding:20,flexDirection:'row',overflow:'hidden',minHeight:190},welcomeOver:{color:'#B5D5C2',fontSize:9,fontWeight:'900',letterSpacing:1.8},welcomeTitle:{color:C.white,fontSize:24,fontWeight:'900',lineHeight:29,marginTop:9,maxWidth:240},welcomeSub:{color:'#D1E3D8',fontSize:12,lineHeight:18,marginTop:7,maxWidth:240},whitePill:{alignSelf:'flex-start',backgroundColor:C.gold,borderRadius:30,paddingHorizontal:15,paddingVertical:10,marginTop:15},whitePillText:{color:C.green,fontSize:12,fontWeight:'900'},welcomeArt:{fontSize:75,color:'#C8E1D2',position:'absolute',right:12,top:35,opacity:0.22},statRow:{flexDirection:'row',gap:12,marginTop:13},stat:{flex:1,backgroundColor:C.white,borderRadius:17,padding:14,borderWidth:1,borderColor:C.line},statIcon:{fontSize:18,color:C.green},statValue:{fontSize:23,fontWeight:'900',color:C.ink,marginTop:7},statLabel:{fontSize:11,color:C.muted,marginTop:2},sectionHead:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginTop:24,marginBottom:11},sectionTitle:{fontSize:17,fontWeight:'900',color:C.ink,letterSpacing:-0.3},taskCard:{backgroundColor:C.white,borderRadius:18,padding:16,borderWidth:1,borderColor:C.line,marginBottom:11},taskTop:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},category:{fontSize:9,fontWeight:'900',letterSpacing:1.3,color:C.green2,backgroundColor:C.mint,overflow:'hidden',paddingHorizontal:9,paddingVertical:6,borderRadius:20,alignSelf:'flex-start'},reward:{fontSize:12,fontWeight:'900',color:'#9A742B'},taskTitle:{fontSize:16,fontWeight:'900',color:C.ink,marginTop:12},taskDesc:{fontSize:12,color:C.muted,lineHeight:18,marginTop:5},taskBottom:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginTop:13,paddingTop:11,borderTopWidth:1,borderTopColor:C.line},metaText:{fontSize:11,color:C.muted},openText:{fontSize:11,color:C.green2,fontWeight:'900'},adminBanner:{backgroundColor:'#F0E7D1',borderRadius:17,padding:16,marginTop:6},adminTitle:{fontSize:14,fontWeight:'900',color:C.green},adminSub:{fontSize:12,color:'#75623B',marginTop:4},taskStatusControl:{backgroundColor:C.mint,borderRadius:13,padding:14,marginTop:13},taskStatusText:{fontSize:12,color:C.green2,fontWeight:'900'},back:{color:C.green2,fontSize:13,fontWeight:'800',marginBottom:16},detailCard:{backgroundColor:C.white,borderRadius:22,padding:20,borderWidth:1,borderColor:C.line},detailTitle:{fontSize:24,fontWeight:'900',color:C.ink,marginTop:15,lineHeight:29},detailDescription:{fontSize:14,color:C.muted,lineHeight:22,marginTop:13},detailMeta:{flexDirection:'row',gap:18,marginTop:18},sectionHeadDummy:{},bodyCopy:{fontSize:13,color:C.muted,lineHeight:21,marginTop:7,marginBottom:8},workCard:{backgroundColor:C.white,borderRadius:17,padding:16,borderWidth:1,borderColor:C.line,marginBottom:11},workTitle:{fontSize:14,fontWeight:'800',color:C.ink},statusPill:{alignSelf:'flex-start',borderRadius:20,paddingHorizontal:10,paddingVertical:6,fontSize:10,fontWeight:'900',overflow:'hidden',marginTop:9},statusPending:{backgroundColor:'#FFF3D9',color:'#88651D'},statusApproved:{backgroundColor:'#E1F4E7',color:'#24633F'},statusRejected:{backgroundColor:'#FCE8E8',color:C.red},proofPreview:{fontSize:12,color:C.muted,lineHeight:18,marginTop:9},reviewActions:{flexDirection:'row',gap:9,marginTop:6},walletCard:{backgroundColor:C.green,borderRadius:23,padding:22,marginTop:4},walletLabel:{fontSize:9,color:'#B5D5C2',fontWeight:'900',letterSpacing:1.7},walletPoints:{fontSize:42,fontWeight:'900',color:C.white,marginTop:9},walletFoot:{fontSize:11,color:'#C5DDD1',marginTop:7,lineHeight:16},ledgerRow:{flexDirection:'row',alignItems:'center',backgroundColor:C.white,padding:13,borderRadius:15,marginBottom:9,borderWidth:1,borderColor:C.line},ledgerIcon:{width:36,height:36,borderRadius:12,backgroundColor:C.mint,alignItems:'center',justifyContent:'center',marginRight:11},ledgerPoints:{fontSize:14,fontWeight:'900',color:C.green2},profileCard:{backgroundColor:C.white,borderRadius:22,alignItems:'center',padding:22,borderWidth:1,borderColor:C.line},profileAvatar:{width:64,height:64,borderRadius:22,backgroundColor:C.mint,alignItems:'center',justifyContent:'center'},profileAvatarText:{fontSize:25,fontWeight:'900',color:C.green},profileName:{fontSize:18,fontWeight:'900',color:C.ink,marginTop:12},roleChip:{fontSize:9,fontWeight:'900',color:C.green2,backgroundColor:C.mint,borderRadius:20,paddingHorizontal:11,paddingVertical:6,overflow:'hidden',marginTop:12},menuCard:{backgroundColor:C.white,borderRadius:17,paddingHorizontal:15,marginTop:15,borderWidth:1,borderColor:C.line},menuRow:{paddingVertical:17,borderBottomWidth:1,borderBottomColor:C.line,flexDirection:'row',justifyContent:'space-between'},menuLabel:{fontSize:13,color:C.ink,fontWeight:'700'},menuArrow:{fontSize:20,color:C.muted,marginTop:-4},empty:{alignItems:'center',padding:30,backgroundColor:C.white,borderRadius:18,borderWidth:1,borderColor:C.line,marginTop:8},emptyMark:{fontSize:24,color:'#B89652'},emptyTitle:{fontSize:15,fontWeight:'900',color:C.ink,marginTop:10},tabbar:{flexDirection:'row',backgroundColor:C.white,borderTopWidth:1,borderTopColor:C.line,paddingTop:9,paddingBottom:Platform.OS==='ios'?12:8},tab:{flex:1,alignItems:'center',gap:3},tabIcon:{fontSize:19,color:'#91A098'},tabActive:{color:C.green,fontWeight:'900'},tabText:{fontSize:9,color:C.muted},tabTextActive:{color:C.green,fontWeight:'900'}
});
