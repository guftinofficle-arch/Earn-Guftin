import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, KeyboardAvoidingView, Platform, Pressable,
  SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, View
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_URL = (process.env.EXPO_PUBLIC_EARN_GUFTIN_API_URL || '').trim().replace(/\/$/, '');
const TOKEN_KEY = 'earn_guftin_access_token';

export default function App() {
  const [mode, setMode] = useState('auth');
  const [authStep, setAuthStep] = useState('credentials');
  const [user, setUser] = useState(null);
  const [role, setRole] = useState('member');
  const [screen, setScreen] = useState('Home');
  const [tasks, setTasks] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [reviewQueue, setReviewQueue] = useState([]);
  const [adminOverview, setAdminOverview] = useState(null);
  const [ledger, setLedger] = useState([]);
  const [selected, setSelected] = useState(null);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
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

  async function apiRequest(path, method = 'GET', body = undefined, tokenOverride = undefined) {
    if (!API_URL) throw new Error('Production API URL is not configured in this app build.');
    const token = tokenOverride !== undefined ? tokenOverride : await AsyncStorage.getItem(TOKEN_KEY);
    const headers = { Accept: 'application/json', 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    let response;
    try {
      response = await fetch(`${API_URL}${path}`, {
        method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) })
      });
    } catch {
      throw new Error('Could not reach Earn Guftin server. Check your internet connection or server status.');
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.detail || data.message || `Request failed (${response.status}).`);
    return data;
  }

  useEffect(() => {
    let active = true;
    (async () => {
      if (!API_URL) return;
      const token = await AsyncStorage.getItem(TOKEN_KEY);
      if (!token || !active) return;
      try {
        const profile = await apiRequest('/api/earn-guftin/me', 'GET', undefined, token);
        if (!active) return;
        await hydrateBackend(token);
        setMode('backend');
      } catch {
        await AsyncStorage.removeItem(TOKEN_KEY);
      }
    })();
    return () => { active = false; };
  }, []);

  async function hydrateBackend(tokenOverride = undefined) {
    const [profile, taskRows, subRows, pointRows] = await Promise.all([
      apiRequest('/api/earn-guftin/me', 'GET', undefined, tokenOverride),
      apiRequest('/api/earn-guftin/tasks', 'GET', undefined, tokenOverride),
      apiRequest('/api/earn-guftin/submissions', 'GET', undefined, tokenOverride),
      apiRequest('/api/earn-guftin/wallet', 'GET', undefined, tokenOverride)
    ]);
    setUser(profile); setRole(profile.role || 'member');
    setTasks(taskRows || []); setSubmissions(subRows || []); setLedger(pointRows || []);
    if (profile.role === 'admin') {
      const [queue, overview] = await Promise.all([
        apiRequest('/api/earn-guftin/admin/submissions', 'GET', undefined, tokenOverride),
        apiRequest('/api/earn-guftin/admin/overview', 'GET', undefined, tokenOverride)
      ]);
      setReviewQueue(queue || []);
      setAdminOverview(overview || null);
    } else {
      setReviewQueue([]);
      setAdminOverview(null);
    }
  }

  async function authenticate() {
    const email = authEmail.trim().toLowerCase();
    if (!API_URL) return Alert.alert('Server setup required', 'The Earn Guftin API address has not been configured in this app build yet.');
    if (!email || authPassword.length < 8) return Alert.alert('Check your details', 'Enter an email and a password with at least 8 characters.');
    if (isSignup && displayName.trim().length < 2) return Alert.alert('Add your name', 'Please enter a display name with at least 2 characters.');
    setBusy(true);
    try {
      if (isSignup) {
        await apiRequest('/api/earn-guftin/auth/register', 'POST', { email, password: authPassword, display_name: displayName.trim() }, null);
        setAuthStep('verify');
        Alert.alert('Check your email', 'A six-digit verification code has been sent. It expires in 10 minutes.');
      } else {
        const result = await apiRequest('/api/earn-guftin/auth/login', 'POST', { email, password: authPassword }, null);
        await AsyncStorage.setItem(TOKEN_KEY, result.access_token);
        await hydrateBackend(result.access_token);
        setMode('backend'); setAuthStep('credentials');
      }
    } catch (e) { Alert.alert('Account error', e.message || 'Please try again.'); }
    finally { setBusy(false); }
  }

  async function verifyAccount() {
    if (!/^\d{6}$/.test(verificationCode)) return Alert.alert('Enter code', 'Enter the six-digit code sent to your email.');
    setBusy(true);
    try {
      const result = await apiRequest('/api/earn-guftin/auth/verify', 'POST', { email: authEmail.trim().toLowerCase(), code: verificationCode }, null);
      await AsyncStorage.setItem(TOKEN_KEY, result.access_token);
      await hydrateBackend(result.access_token);
      setMode('backend'); setAuthStep('credentials'); setVerificationCode('');
      Alert.alert(result.user.role === 'admin' ? 'Owner access activated' : 'Email verified', result.user.role === 'admin' ? 'Your official email is verified. Owner/Admin tools are now unlocked.' : 'Your account is ready.');
    } catch (e) { Alert.alert('Verification failed', e.message || 'Check the code and try again.'); }
    finally { setBusy(false); }
  }

  async function resendCode() {
    setBusy(true);
    try {
      await apiRequest('/api/earn-guftin/auth/resend-code', 'POST', { email: authEmail.trim().toLowerCase() }, null);
      Alert.alert('Code requested', 'If your account is awaiting verification, a new code will be sent.');
    } catch (e) { Alert.alert('Could not send code', e.message); }
    finally { setBusy(false); }
  }

  async function requestPasswordReset() {
    const email = authEmail.trim().toLowerCase();
    if (!email) return Alert.alert('Enter your email', 'Enter your account email first.');
    setBusy(true);
    try {
      await apiRequest('/api/earn-guftin/auth/forgot-password', 'POST', { email }, null);
      setAuthStep('reset');
      Alert.alert('Check your email', 'If the account exists, a six-digit password reset code will arrive.');
    } catch (e) { Alert.alert('Reset request failed', e.message); }
    finally { setBusy(false); }
  }

  async function resetPassword() {
    if (!/^\d{6}$/.test(resetCode) || newPassword.length < 8) return Alert.alert('Check details', 'Enter the six-digit code and a new password of at least 8 characters.');
    setBusy(true);
    try {
      await apiRequest('/api/earn-guftin/auth/reset-password', 'POST', { email: authEmail.trim().toLowerCase(), code: resetCode, new_password: newPassword }, null);
      setAuthStep('credentials'); setIsSignup(false); setAuthPassword(''); setResetCode(''); setNewPassword('');
      Alert.alert('Password updated', 'You can now sign in with your new password.');
    } catch (e) { Alert.alert('Could not reset password', e.message); }
    finally { setBusy(false); }
  }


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
      if (editingTaskId) await apiRequest(`/api/earn-guftin/tasks/${editingTaskId}`, 'PATCH', payload);
      else await apiRequest('/api/earn-guftin/tasks', 'POST', payload);
      await hydrateBackend();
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
      await apiRequest(`/api/earn-guftin/tasks/${selected.id}/submissions`, 'POST', { proof_text: proof.trim() });
      await hydrateBackend();
      setProof(''); setSelected(null); setScreen('My Work');
      Alert.alert('Submitted for review', 'Your work is marked as pending. Points are not added until a reviewer approves it.');
    } catch (e) { Alert.alert('Submission failed', e.message || 'Please try again.'); }
    finally { setBusy(false); }
  }

  async function reviewSubmission(item, approve) {
    try {
      await apiRequest(`/api/earn-guftin/admin/submissions/${item.id}/review`, 'POST', { approve, reviewer_note: null });
      await hydrateBackend();
      const queue = await apiRequest('/api/earn-guftin/admin/submissions');
      setReviewQueue(queue || []);
      Alert.alert('Review saved', approve ? 'Approved. Points have been added to the member ledger.' : 'Submission rejected with no points credited.');
    } catch (e) { Alert.alert('Review failed', e.message || 'Please try again.'); }
  }

  async function loadReviewQueue() {
    try {
      const data = await apiRequest('/api/earn-guftin/admin/submissions');
      setReviewQueue(data || []); setScreen('Review');
    } catch (e) { Alert.alert('Could not load queue', e.message); }
  }

  async function signOut() {
    await AsyncStorage.removeItem(TOKEN_KEY);
    setMode('auth'); setAuthStep('credentials'); setUser(null); setRole('member'); setScreen('Home'); setTasks([]); setSubmissions([]); setLedger([]);
  }

  const pendingCount = reviewQueue.filter(s => s.status === 'pending').length;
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
        <Text style={styles.h2}>{authStep === 'verify' ? 'Verify your email' : authStep === 'reset' ? 'Reset your password' : isSignup ? 'Create your account' : 'Welcome back'}</Text>
        <Text style={styles.muted}>Email verification and secure server-side task reviews.</Text>
        <TextInput style={styles.input} placeholder="Email address" placeholderTextColor={C.muted} autoCapitalize="none" keyboardType="email-address" value={authEmail} onChangeText={setAuthEmail} editable={authStep !== 'verify'} />
        {authStep === 'credentials' && <>
          {isSignup && <TextInput style={styles.input} placeholder="Your display name" placeholderTextColor={C.muted} value={displayName} onChangeText={setDisplayName} />}
          <TextInput style={styles.input} placeholder="Password (8+ characters)" placeholderTextColor={C.muted} secureTextEntry value={authPassword} onChangeText={setAuthPassword} />
          <PrimaryButton title={busy ? 'Please wait…' : isSignup ? 'Create account' : 'Sign in'} onPress={authenticate} disabled={busy} />
          {!isSignup && <Pressable onPress={requestPasswordReset} style={styles.linkButton}><Text style={styles.linkText}>Forgot password?</Text></Pressable>}
          <Pressable onPress={() => setIsSignup(!isSignup)} style={styles.linkButton}><Text style={styles.linkText}>{isSignup ? 'Already have an account? Sign in' : 'New here? Create an account'}</Text></Pressable>
        </>}
        {authStep === 'verify' && <>
          <TextInput style={styles.input} placeholder="6-digit email code" placeholderTextColor={C.muted} keyboardType="number-pad" maxLength={6} value={verificationCode} onChangeText={setVerificationCode} />
          <PrimaryButton title={busy ? 'Verifying…' : 'Verify email'} onPress={verifyAccount} disabled={busy} />
          <Pressable onPress={resendCode} style={styles.linkButton}><Text style={styles.linkText}>Resend verification code</Text></Pressable>
          <Pressable onPress={() => setAuthStep('credentials')} style={styles.linkButton}><Text style={styles.linkText}>Back</Text></Pressable>
        </>}
        {authStep === 'reset' && <>
          <TextInput style={styles.input} placeholder="6-digit reset code" placeholderTextColor={C.muted} keyboardType="number-pad" maxLength={6} value={resetCode} onChangeText={setResetCode} />
          <TextInput style={styles.input} placeholder="New password (8+ characters)" placeholderTextColor={C.muted} secureTextEntry value={newPassword} onChangeText={setNewPassword} />
          <PrimaryButton title={busy ? 'Updating…' : 'Update password'} onPress={resetPassword} disabled={busy} />
          <Pressable onPress={() => setAuthStep('credentials')} style={styles.linkButton}><Text style={styles.linkText}>Back to sign in</Text></Pressable>
        </>}
        {!API_URL && <View style={styles.setupNotice}>
          <Text style={styles.setupTitle}>Server address required</Text>
          <Text style={styles.setupCopy}>This app build needs EXPO_PUBLIC_EARN_GUFTIN_API_URL from the deployed Karaboz Earn Guftin API. No demo accounts or sample tasks are included.</Text>
        </View>}
        <Text style={styles.tinyCenter}>{API_URL ? 'Secure Earn Guftin service' : 'Production API address is not configured'}</Text>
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
          {role === 'admin' && <Pressable style={styles.adminBanner} onPress={() => setScreen('Owner dashboard')}><Text style={styles.adminTitle}>✦ Owner dashboard</Text><Text style={styles.adminSub}>Members, task rewards and pending reviews · {pendingCount} waiting</Text></Pressable>}
        </>}
        {screen === 'Owner dashboard' && role === 'admin' && <>
          <Section title="Owner dashboard" subtitle="Your live task and review workspace." />
          <View style={styles.statRow}>
            <Stat label="Verified members" value={String(adminOverview?.active_members ?? 0)} icon="◉" />
            <Stat label="Published tasks" value={String(adminOverview?.published_tasks ?? 0)} icon="▦" />
          </View>
          <View style={styles.statRow}>
            <Stat label="Waiting review" value={String(adminOverview?.pending_submissions ?? pendingCount)} icon="☷" />
            <Stat label="Points issued" value={String(adminOverview?.points_issued ?? 0)} icon="✧" />
          </View>
          <View style={styles.ownerActions}>
            <PrimaryButton title="+ Create a new task" onPress={openCreateTask} />
            <SecondaryButton title="Manage tasks and reward points" onPress={() => setScreen('Manage tasks')} />
            <SecondaryButton title={`Review pending work (${adminOverview?.pending_submissions ?? pendingCount})`} onPress={loadReviewQueue} />
          </View>
          <Text style={styles.ownerNote}>Points are internal app rewards, not cash. You award them only after reviewing completed work.</Text>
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
          <Text style={styles.bodyCopy}>Set clear task instructions and reward points. Points are in-app rewards, not cash. Never ask users for passwords, one-time codes, identity or financial documents.</Text>
          <TextInput style={styles.input} placeholder="Task title" placeholderTextColor={C.muted} value={taskTitle} onChangeText={setTaskTitle} />
          <TextInput style={[styles.input, styles.multiline]} placeholder="Instructions and what to submit" placeholderTextColor={C.muted} multiline value={taskDescription} onChangeText={setTaskDescription} />
          <TextInput style={styles.input} placeholder="Category (e.g. Design)" placeholderTextColor={C.muted} value={taskCategory} onChangeText={setTaskCategory} />
          <TextInput style={styles.input} placeholder="Reward points (1–10,000)" placeholderTextColor={C.muted} keyboardType="number-pad" value={taskPoints} onChangeText={setTaskPoints} />
          <Pressable style={styles.taskStatusControl} onPress={cycleTaskStatus}><Text style={styles.taskStatusText}>Task status: {taskStatus.toUpperCase()} · Tap to change</Text></Pressable>
          <PrimaryButton title={busy ? 'Saving…' : editingTaskId ? 'Save task changes' : 'Publish task'} onPress={createTask} disabled={busy} />
        </>}
        {screen === 'My Work' && <>
          <Section title="My submissions" subtitle="Track every task you have submitted." />
          {submissions.map(s => <View key={s.id} style={styles.workCard}><Text style={styles.workTitle}>{s.task_title || s.tasks?.title || 'Task submission'}</Text><Text style={styles.mutedSmall}>{new Date(s.created_at).toLocaleDateString()}</Text><StatusPill status={s.status} /><Text style={styles.proofPreview} numberOfLines={3}>{s.proof_text}</Text></View>)}
          {submissions.length === 0 && <Empty title="Nothing submitted yet" text="Your submitted work and review updates will appear here." />}
        </>}
        {screen === 'Review' && <>
          <Section title="Review queue" subtitle="Check work fairly before approving points." />
          {reviewQueue.filter(s => s.status === 'pending').map(s => <View key={s.id} style={styles.workCard}><Text style={styles.workTitle}>{s.task_title || s.tasks?.title || 'Task submission'}</Text><Text style={styles.mutedSmall}>{s.email || 'Verified member'} · {s.reward_points || 0} points</Text><Text style={styles.proofPreview}>{s.proof_text}</Text><View style={styles.reviewActions}><SecondaryButton title="Reject" onPress={() => reviewSubmission(s,false)} /><PrimaryButton title="Approve" onPress={() => reviewSubmission(s,true)} /></View></View>)}
          {reviewQueue.filter(s => s.status === 'pending').length === 0 && <Empty title="All caught up" text="There are no submissions waiting for review." />}
        </>}
        {screen === 'Wallet' && <>
          <View style={styles.walletCard}><Text style={styles.walletLabel}>TOTAL REVIEWED POINTS</Text><Text style={styles.walletPoints}>{points.toLocaleString()}</Text><Text style={styles.walletFoot}>Internal progress points only. No cash withdrawal service is enabled.</Text></View>
          <Section title="Points history" />
          {ledger.map((item, i) => <View key={item.id || i} style={styles.ledgerRow}><View style={styles.ledgerIcon}><Text>✧</Text></View><View style={{flex:1}}><Text style={styles.workTitle}>{item.reason || 'Approved task'}</Text><Text style={styles.mutedSmall}>{item.created_at ? new Date(item.created_at).toLocaleDateString() : 'Preview'}</Text></View><Text style={styles.ledgerPoints}>+{item.points}</Text></View>)}
          {ledger.length === 0 && <Empty title="Your progress starts here" text="Approved task points will show up in this history." />}
        </>}
        {screen === 'Profile' && <>
          <View style={styles.profileCard}><View style={styles.profileAvatar}><Text style={styles.profileAvatarText}>{(user?.email || 'G').slice(0,1).toUpperCase()}</Text></View><Text style={styles.profileName}>{user?.display_name || user?.email?.split('@')[0] || 'Member'}</Text><Text style={styles.muted}>{user?.email}</Text><Text style={styles.roleChip}>{role === 'admin' ? 'ADMIN' : 'MEMBER'}</Text></View>
          <View style={styles.menuCard}><MenuRow label="My submissions" onPress={() => setScreen('My Work')} /><MenuRow label="Points history" onPress={() => setScreen('Wallet')} />{role === 'admin' && <><MenuRow label="Owner dashboard" onPress={() => setScreen('Owner dashboard')} /><MenuRow label="Create a task" onPress={openCreateTask} /><MenuRow label="Manage tasks and points" onPress={() => setScreen('Manage tasks')} /><MenuRow label="Review submissions" onPress={loadReviewQueue} /></>}<MenuRow label="Sign out" danger onPress={signOut} /></View>
          <Text style={styles.tinyCenter}>Earn Guftin · Production build 1.1</Text>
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
  page:{flex:1,backgroundColor:C.paper}, authPage:{flex:1,backgroundColor:C.green}, authHero:{height:250,alignItems:'center',justifyContent:'center',overflow:'hidden'}, logo:{width:62,height:62,borderRadius:22,backgroundColor:C.gold,alignItems:'center',justifyContent:'center',borderWidth:4,borderColor:'rgba(255,255,255,0.18)'},logoText:{fontSize:21,fontWeight:'900',color:C.green},brand:{fontSize:30,fontWeight:'900',color:C.white,marginTop:13,letterSpacing:-0.8},tagline:{fontSize:14,color:'#C5DDD1',marginTop:5},heroOrb:{position:'absolute',width:220,height:220,borderRadius:110,borderWidth:1,borderColor:'rgba(255,255,255,0.08)',top:-125,right:-50},authCard:{flex:1,backgroundColor:C.paper,borderTopLeftRadius:30,borderTopRightRadius:30,padding:24,paddingTop:28},h2:{fontSize:24,fontWeight:'900',color:C.ink,letterSpacing:-0.5},muted:{fontSize:13,color:C.muted,lineHeight:19,marginTop:4},mutedSmall:{fontSize:11,color:C.muted},input:{backgroundColor:C.white,borderWidth:1,borderColor:C.line,borderRadius:15,paddingHorizontal:16,paddingVertical:14,fontSize:14,color:C.ink,marginTop:13},multiline:{minHeight:125,textAlignVertical:'top',paddingTop:15},primary:{backgroundColor:C.green,borderRadius:15,paddingVertical:15,paddingHorizontal:18,alignItems:'center',justifyContent:'center',marginTop:14,flex:1},primaryText:{color:C.white,fontWeight:'800',fontSize:14},secondary:{borderWidth:1,borderColor:'#B9C9BF',borderRadius:15,paddingVertical:14,paddingHorizontal:16,alignItems:'center',justifyContent:'center',marginTop:10},secondaryText:{color:C.green,fontWeight:'800',fontSize:13},linkButton:{alignItems:'center',padding:15},linkText:{color:C.green2,fontSize:13,fontWeight:'800'},separator:{flexDirection:'row',alignItems:'center',gap:10,marginTop:8,marginBottom:3},line:{height:1,backgroundColor:C.line,flex:1},tinyCenter:{fontSize:10,color:C.muted,textAlign:'center',marginTop:15,lineHeight:15},topbar:{backgroundColor:C.green,paddingHorizontal:21,paddingTop:14,paddingBottom:19,flexDirection:'row',justifyContent:'space-between',alignItems:'center'},topEyebrow:{color:'#A8C9B8',fontSize:9,fontWeight:'900',letterSpacing:2},topTitle:{color:C.white,fontSize:21,fontWeight:'900',marginTop:4,letterSpacing:-0.5},avatar:{width:39,height:39,borderRadius:14,backgroundColor:'#D6E8DB',alignItems:'center',justifyContent:'center'},avatarText:{fontWeight:'900',color:C.green,fontSize:16},content:{padding:18,paddingBottom:28},previewNotice:{backgroundColor:'#FFF3D9',borderRadius:10,padding:9,marginBottom:14},previewText:{fontSize:10,color:'#785A1D',fontWeight:'900',letterSpacing:0.4,textAlign:'center'},welcomeCard:{backgroundColor:C.green2,borderRadius:23,padding:20,flexDirection:'row',overflow:'hidden',minHeight:190},welcomeOver:{color:'#B5D5C2',fontSize:9,fontWeight:'900',letterSpacing:1.8},welcomeTitle:{color:C.white,fontSize:24,fontWeight:'900',lineHeight:29,marginTop:9,maxWidth:240},welcomeSub:{color:'#D1E3D8',fontSize:12,lineHeight:18,marginTop:7,maxWidth:240},whitePill:{alignSelf:'flex-start',backgroundColor:C.gold,borderRadius:30,paddingHorizontal:15,paddingVertical:10,marginTop:15},whitePillText:{color:C.green,fontSize:12,fontWeight:'900'},welcomeArt:{fontSize:75,color:'#C8E1D2',position:'absolute',right:12,top:35,opacity:0.22},statRow:{flexDirection:'row',gap:12,marginTop:13},stat:{flex:1,backgroundColor:C.white,borderRadius:17,padding:14,borderWidth:1,borderColor:C.line},statIcon:{fontSize:18,color:C.green},statValue:{fontSize:23,fontWeight:'900',color:C.ink,marginTop:7},statLabel:{fontSize:11,color:C.muted,marginTop:2},sectionHead:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginTop:24,marginBottom:11},sectionTitle:{fontSize:17,fontWeight:'900',color:C.ink,letterSpacing:-0.3},taskCard:{backgroundColor:C.white,borderRadius:18,padding:16,borderWidth:1,borderColor:C.line,marginBottom:11},taskTop:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},category:{fontSize:9,fontWeight:'900',letterSpacing:1.3,color:C.green2,backgroundColor:C.mint,overflow:'hidden',paddingHorizontal:9,paddingVertical:6,borderRadius:20,alignSelf:'flex-start'},reward:{fontSize:12,fontWeight:'900',color:'#9A742B'},taskTitle:{fontSize:16,fontWeight:'900',color:C.ink,marginTop:12},taskDesc:{fontSize:12,color:C.muted,lineHeight:18,marginTop:5},taskBottom:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginTop:13,paddingTop:11,borderTopWidth:1,borderTopColor:C.line},metaText:{fontSize:11,color:C.muted},openText:{fontSize:11,color:C.green2,fontWeight:'900'},adminBanner:{backgroundColor:'#F0E7D1',borderRadius:17,padding:16,marginTop:6},adminTitle:{fontSize:14,fontWeight:'900',color:C.green},adminSub:{fontSize:12,color:'#75623B',marginTop:4},ownerActions:{marginTop:12},ownerNote:{fontSize:11,color:C.muted,lineHeight:17,marginTop:13,marginBottom:8},setupNotice:{backgroundColor:'#FFF3D9',borderRadius:16,padding:14,marginTop:18,borderWidth:1,borderColor:'#EAD8A8'},setupTitle:{fontSize:13,fontWeight:'900',color:'#785A1D'},setupCopy:{fontSize:11,color:'#785A1D',lineHeight:17,marginTop:6},taskStatusControl:{backgroundColor:C.mint,borderRadius:13,padding:14,marginTop:13},taskStatusText:{fontSize:12,color:C.green2,fontWeight:'900'},back:{color:C.green2,fontSize:13,fontWeight:'800',marginBottom:16},detailCard:{backgroundColor:C.white,borderRadius:22,padding:20,borderWidth:1,borderColor:C.line},detailTitle:{fontSize:24,fontWeight:'900',color:C.ink,marginTop:15,lineHeight:29},detailDescription:{fontSize:14,color:C.muted,lineHeight:22,marginTop:13},detailMeta:{flexDirection:'row',gap:18,marginTop:18},sectionHeadDummy:{},bodyCopy:{fontSize:13,color:C.muted,lineHeight:21,marginTop:7,marginBottom:8},workCard:{backgroundColor:C.white,borderRadius:17,padding:16,borderWidth:1,borderColor:C.line,marginBottom:11},workTitle:{fontSize:14,fontWeight:'800',color:C.ink},statusPill:{alignSelf:'flex-start',borderRadius:20,paddingHorizontal:10,paddingVertical:6,fontSize:10,fontWeight:'900',overflow:'hidden',marginTop:9},statusPending:{backgroundColor:'#FFF3D9',color:'#88651D'},statusApproved:{backgroundColor:'#E1F4E7',color:'#24633F'},statusRejected:{backgroundColor:'#FCE8E8',color:C.red},proofPreview:{fontSize:12,color:C.muted,lineHeight:18,marginTop:9},reviewActions:{flexDirection:'row',gap:9,marginTop:6},walletCard:{backgroundColor:C.green,borderRadius:23,padding:22,marginTop:4},walletLabel:{fontSize:9,color:'#B5D5C2',fontWeight:'900',letterSpacing:1.7},walletPoints:{fontSize:42,fontWeight:'900',color:C.white,marginTop:9},walletFoot:{fontSize:11,color:'#C5DDD1',marginTop:7,lineHeight:16},ledgerRow:{flexDirection:'row',alignItems:'center',backgroundColor:C.white,padding:13,borderRadius:15,marginBottom:9,borderWidth:1,borderColor:C.line},ledgerIcon:{width:36,height:36,borderRadius:12,backgroundColor:C.mint,alignItems:'center',justifyContent:'center',marginRight:11},ledgerPoints:{fontSize:14,fontWeight:'900',color:C.green2},profileCard:{backgroundColor:C.white,borderRadius:22,alignItems:'center',padding:22,borderWidth:1,borderColor:C.line},profileAvatar:{width:64,height:64,borderRadius:22,backgroundColor:C.mint,alignItems:'center',justifyContent:'center'},profileAvatarText:{fontSize:25,fontWeight:'900',color:C.green},profileName:{fontSize:18,fontWeight:'900',color:C.ink,marginTop:12},roleChip:{fontSize:9,fontWeight:'900',color:C.green2,backgroundColor:C.mint,borderRadius:20,paddingHorizontal:11,paddingVertical:6,overflow:'hidden',marginTop:12},menuCard:{backgroundColor:C.white,borderRadius:17,paddingHorizontal:15,marginTop:15,borderWidth:1,borderColor:C.line},menuRow:{paddingVertical:17,borderBottomWidth:1,borderBottomColor:C.line,flexDirection:'row',justifyContent:'space-between'},menuLabel:{fontSize:13,color:C.ink,fontWeight:'700'},menuArrow:{fontSize:20,color:C.muted,marginTop:-4},empty:{alignItems:'center',padding:30,backgroundColor:C.white,borderRadius:18,borderWidth:1,borderColor:C.line,marginTop:8},emptyMark:{fontSize:24,color:'#B89652'},emptyTitle:{fontSize:15,fontWeight:'900',color:C.ink,marginTop:10},tabbar:{flexDirection:'row',backgroundColor:C.white,borderTopWidth:1,borderTopColor:C.line,paddingTop:9,paddingBottom:Platform.OS==='ios'?12:8},tab:{flex:1,alignItems:'center',gap:3},tabIcon:{fontSize:19,color:'#91A098'},tabActive:{color:C.green,fontWeight:'900'},tabText:{fontSize:9,color:C.muted},tabTextActive:{color:C.green,fontWeight:'900'}
});
