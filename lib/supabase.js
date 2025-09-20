import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Auth functions
export const signUp = async (email, password, userType, profileData, locationData = {}) => {
  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          user_type: userType,
          full_name: profileData.fullName,
          first_name: profileData.firstName,
          last_name: profileData.lastName,
          phone: profileData.phone,
          address: profileData.address,
          city: profileData.city,
          state: profileData.state,
          postal_code: profileData.postalCode,
          assigned_area_id: locationData.areaId,
          assigned_department_id: locationData.departmentId,
        },
      },
    });

    if (error) return { error };

    // Create profile record
    if (data.user) {
      const profilePayload = {
        id: data.user.id,
        email: data.user.email,
        user_type: userType,
        full_name: profileData.fullName,
        first_name: profileData.firstName,
        last_name: profileData.lastName,
        phone: profileData.phone,
        address: profileData.address,
        city: profileData.city,
        state: profileData.state,
        postal_code: profileData.postalCode,
        assigned_area_id: locationData.areaId || null,
        assigned_department_id: locationData.departmentId || null,
        is_verified: false,
        points: 0,
        notification_settings: {
          email: true,
          push: true,
          sms: false,
        },
      };

      const { error: profileError } = await supabase
        .from('profiles')
        .insert([profilePayload]);

      if (profileError) {
        console.error('Profile creation error:', profileError);
        return { error: profileError };
      }
    }

    return { data, error: null };
  } catch (error) {
    return { error };
  }
};

export const signIn = async (email, password) => {
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    return { data, error };
  } catch (error) {
    return { error };
  }
};

export const signOut = async () => {
  const { error } = await supabase.auth.signOut();
  return { error };
};

export const getCurrentUser = async () => {
  try {
    const { data: { user }, error } = await supabase.auth.getUser();
    return { user, error };
  } catch (error) {
    return { user: null, error };
  }
};

export const resetPassword = async (email) => {
  const { error } = await supabase.auth.resetPasswordForEmail(email);
  return { error };
};

export const updatePassword = async (password) => {
  const { error } = await supabase.auth.updateUser({ password });
  return { error };
};

// Profile functions
export const getUserProfile = async (userId) => {
  const { data, error } = await supabase
    .from('profiles')
    .select(`
      *,
      assigned_area:areas(id, name, code),
      assigned_department:departments(id, name, code, category)
    `)
    .eq('id', userId)
    .single();
  return { data, error };
};

export const updateUserProfile = async (userId, updates) => {
  const { data, error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', userId)
    .select()
    .single();
  return { data, error };
};

export const updateUserPoints = async (userId, action, points) => {
  const { data, error } = await supabase.rpc('update_user_points', {
    user_id: userId,
    action_type: action,
    points_to_add: points,
  });
  return { data, error };
};

// Areas and Departments
export const getAreas = async () => {
  const { data, error } = await supabase
    .from('areas')
    .select('*')
    .eq('is_active', true)
    .order('name');
  return { data, error };
};

export const getDepartments = async (areaId = null) => {
  let query = supabase
    .from('departments')
    .select('*')
    .eq('is_active', true)
    .order('name');

  if (areaId) {
    // Filter departments by area if needed
    query = query.eq('area_id', areaId);
  }

  const { data, error } = await query;
  return { data, error };
};

export const getWards = async () => {
  const { data, error } = await supabase
    .from('issues')
    .select('ward')
    .not('ward', 'is', null);
  
  const uniqueWards = [...new Set(data?.map(item => item.ward))];
  return { data: uniqueWards, error };
};

// Issues functions
export const createIssue = async (issueData) => {
  const { data, error } = await supabase
    .from('issues')
    .insert([issueData])
    .select()
    .single();
  return { data, error };
};

export const getIssues = async (filters = {}) => {
  let query = supabase
    .from('issues')
    .select(`
      *,
      profiles:user_id (
        full_name,
        first_name,
        user_type,
        avatar_url
      ),
      current_assignee:current_assignee_id (
        full_name,
        user_type
      ),
      assigned_area:assigned_area_id (
        name,
        code
      ),
      assigned_department:assigned_department_id (
        name,
        code,
        category
      ),
      assignments:issue_assignments (
        id,
        assignment_type,
        assigned_by,
        assigned_to,
        created_at,
        assigned_by_profile:assigned_by (
          full_name,
          user_type
        ),
        assigned_to_profile:assigned_to (
          full_name,
          user_type
        )
      )
    `)
    .order('created_at', { ascending: false });

  // Apply filters
  if (filters.status) {
    query = query.eq('status', filters.status);
  }
  if (filters.category) {
    query = query.eq('category', filters.category);
  }
  if (filters.area) {
    query = query.eq('area', filters.area);
  }
  if (filters.ward) {
    query = query.eq('ward', filters.ward);
  }
  if (filters.assignedTo) {
    query = query.eq('current_assignee_id', filters.assignedTo);
  }
  if (filters.workflowStage) {
    query = query.eq('workflow_stage', filters.workflowStage);
  }

  const { data, error } = await query;
  return { data, error };
};

export const getIssueById = async (issueId) => {
  const { data, error } = await supabase
    .from('issues')
    .select(`
      *,
      profiles:user_id (
        full_name,
        first_name,
        user_type,
        email,
        phone
      ),
      current_assignee:current_assignee_id (
        full_name,
        user_type,
        email
      ),
      assigned_area:assigned_area_id (
        name,
        code
      ),
      assigned_department:assigned_department_id (
        name,
        code,
        category
      ),
      assignments:issue_assignments (
        id,
        assignment_type,
        assigned_by,
        assigned_to,
        assignment_notes,
        status,
        created_at,
        assigned_by_profile:assigned_by (
          full_name,
          user_type
        ),
        assigned_to_profile:assigned_to (
          full_name,
          user_type
        )
      ),
      updates:issue_updates (
        id,
        old_status,
        new_status,
        notes,
        created_at,
        updated_by_profile:updated_by (
          full_name,
          user_type
        )
      )
    `)
    .eq('id', issueId)
    .single();
  return { data, error };
};

export const updateIssue = async (issueId, updates) => {
  const { data, error } = await supabase
    .from('issues')
    .update({
      ...updates,
      updated_at: new Date().toISOString(),
    })
    .eq('id', issueId)
    .select()
    .single();
  return { data, error };
};

export const getUserIssues = async () => {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: [], error: null };

  const { data, error } = await supabase
    .from('issues')
    .select(`
      *,
      assigned_area:assigned_area_id (name),
      assigned_department:assigned_department_id (name, category)
    `)
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });
  return { data, error };
};

export const getIssuesWithLocation = async (filters = {}) => {
  let query = supabase
    .from('issues')
    .select('*')
    .not('latitude', 'is', null)
    .not('longitude', 'is', null);

  if (filters.category && filters.category !== 'all') {
    query = query.eq('category', filters.category);
  }
  if (filters.area && filters.area !== 'all') {
    query = query.eq('area', filters.area);
  }
  if (filters.ward && filters.ward !== 'all') {
    query = query.eq('ward', filters.ward);
  }
  if (filters.dateFrom) {
    query = query.gte('created_at', filters.dateFrom);
  }

  const { data, error } = await query.order('created_at', { ascending: false });
  return { data, error };
};

// Issue Assignment Functions
export const assignIssueToDepart = async (issueId, departmentId, notes = '') => {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('User not authenticated');

    // Get department info
    const { data: department, error: deptError } = await supabase
      .from('departments')
      .select('head_admin_id, name')
      .eq('id', departmentId)
      .single();

    if (deptError) throw deptError;

    // Update issue
    const { error: updateError } = await supabase
      .from('issues')
      .update({
        assigned_department_id: departmentId,
        current_assignee_id: department.head_admin_id,
        workflow_stage: 'department_assigned',
        status: 'acknowledged',
        updated_at: new Date().toISOString(),
      })
      .eq('id', issueId);

    if (updateError) throw updateError;

    // Create assignment record
    const { error: assignError } = await supabase
      .from('issue_assignments')
      .insert([{
        issue_id: issueId,
        assigned_by: user.id,
        assigned_to: department.head_admin_id,
        assignment_type: 'area_to_department',
        department_id: departmentId,
        assignment_notes: notes,
        status: 'assigned',
      }]);

    if (assignError) throw assignError;

    // Create issue update record
    const { error: updateRecordError } = await supabase
      .from('issue_updates')
      .insert([{
        issue_id: issueId,
        updated_by: user.id,
        old_status: 'pending',
        new_status: 'acknowledged',
        update_type: 'assignment',
        notes: `Assigned to ${department.name}. ${notes}`,
      }]);

    if (updateRecordError) throw updateRecordError;

    return { error: null };
  } catch (error) {
    return { error };
  }
};

export const getIssuesByWorkflowStage = async (stage, areaId = null, departmentId = null) => {
  let query = supabase
    .from('issues')
    .select(`
      *,
      profiles:user_id (
        full_name,
        first_name,
        user_type,
        email
      ),
      current_assignee:current_assignee_id (
        full_name,
        user_type
      ),
      assigned_area:assigned_area_id (
        name,
        code
      ),
      assigned_department:assigned_department_id (
        name,
        code,
        category
      ),
      assignments:issue_assignments (
        id,
        assignment_type,
        assignment_notes,
        created_at,
        assigned_by_profile:assigned_by (
          full_name,
          user_type
        )
      )
    `)
    .eq('workflow_stage', stage)
    .order('created_at', { ascending: false });

  if (areaId) {
    query = query.eq('assigned_area_id', areaId);
  }
  if (departmentId) {
    query = query.eq('assigned_department_id', departmentId);
  }

  const { data, error } = await query;
  return { data, error };
};

// Tender functions
export const createTender = async (tenderData) => {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('User not authenticated');

  const { data, error } = await supabase
    .from('tenders')
    .insert([{
      ...tenderData,
      posted_by: user.id,
    }])
    .select()
    .single();
  return { data, error };
};

export const getTenders = async (status = 'all') => {
  let query = supabase
    .from('tenders')
    .select(`
      *,
      posted_by_profile:posted_by (
        full_name,
        user_type
      ),
      awarded_to_profile:awarded_to (
        full_name,
        user_type
      ),
      bids (
        id,
        amount,
        status,
        user_id,
        bidder:user_id (
          full_name,
          user_type
        )
      )
    `)
    .order('created_at', { ascending: false });

  if (status !== 'all') {
    query = query.eq('status', status);
  }

  const { data, error } = await query;
  return { data, error };
};

export const createBid = async (bidData) => {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('User not authenticated');

  const { data, error } = await supabase
    .from('bids')
    .insert([{
      ...bidData,
      user_id: user.id,
    }])
    .select()
    .single();
  return { data, error };
};

export const getUserBids = async () => {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: [], error: null };

  const { data, error } = await supabase
    .from('bids')
    .select(`
      *,
      tender:tender_id (
        title,
        status,
        deadline_date,
        category,
        location
      )
    `)
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });
  return { data, error };
};

export const assignTenderToContractor = async (tenderId, contractorId, contractAmount, notes = '') => {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('User not authenticated');

    // Update tender status
    const { error: tenderError } = await supabase
      .from('tenders')
      .update({
        status: 'awarded',
        awarded_to: contractorId,
        awarded_amount: contractAmount,
        awarded_at: new Date().toISOString(),
      })
      .eq('id', tenderId);

    if (tenderError) throw tenderError;

    // Create tender assignment
    const { error: assignError } = await supabase
      .from('tender_assignments')
      .insert([{
        tender_id: tenderId,
        contractor_id: contractorId,
        assigned_by: user.id,
        contract_amount: contractAmount,
        status: 'assigned',
      }]);

    if (assignError) throw assignError;

    // Update related bid status
    const { error: bidError } = await supabase
      .from('bids')
      .update({ status: 'accepted' })
      .eq('tender_id', tenderId)
      .eq('user_id', contractorId);

    if (bidError) throw bidError;

    return { error: null };
  } catch (error) {
    return { error };
  }
};

// Work Progress functions
export const createWorkProgress = async (progressData) => {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('User not authenticated');

  const { data, error } = await supabase
    .from('work_progress')
    .insert([{
      ...progressData,
      contractor_id: user.id,
    }])
    .select()
    .single();
  return { data, error };
};

export const getWorkProgress = async (assignmentId, issueId) => {
  let query = supabase
    .from('work_progress')
    .select(`
      *,
      contractor:contractor_id (
        full_name,
        user_type
      ),
      approved_by_profile:approved_by (
        full_name,
        user_type
      )
    `)
    .order('created_at', { ascending: false });

  if (assignmentId) {
    query = query.eq('assignment_id', assignmentId);
  }
  if (issueId) {
    query = query.eq('issue_id', issueId);
  }

  const { data, error } = await query;
  return { data, error };
};

// Community functions
export const getCommunityFeed = async (filters = {}) => {
  // Get both issues and posts for community feed
  const [issuesResult, postsResult] = await Promise.all([
    supabase
      .from('issues')
      .select(`
        id,
        title,
        description,
        category,
        priority,
        status,
        location_name,
        images,
        tags,
        upvotes,
        downvotes,
        views_count,
        comments_count,
        created_at,
        profiles:user_id (
          full_name,
          first_name,
          user_type,
          avatar_url
        )
      `)
      .order('created_at', { ascending: false })
      .limit(20),
    
    supabase
      .from('community_posts')
      .select(`
        id,
        title,
        content,
        category,
        tags,
        images,
        likes_count,
        comments_count,
        shares_count,
        views_count,
        is_official,
        created_at,
        profiles:user_id (
          full_name,
          first_name,
          user_type,
          avatar_url
        )
      `)
      .order('created_at', { ascending: false })
      .limit(20)
  ]);

  // Combine and format data
  const issues = (issuesResult.data || []).map(issue => ({
    ...issue,
    type: 'issue',
    content: issue.description,
  }));

  const posts = (postsResult.data || []).map(post => ({
    ...post,
    type: 'post',
    description: post.content,
  }));

  const combinedData = [...issues, ...posts]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  return { data: combinedData, error: null };
};

export const getPosts = async () => {
  const { data, error } = await supabase
    .from('community_posts')
    .select(`
      *,
      profiles:user_id (
        full_name,
        first_name,
        user_type,
        avatar_url
      )
    `)
    .order('created_at', { ascending: false });
  return { data, error };
};

// Voting functions
export const voteOnIssue = async (issueId, voteType) => {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('User not authenticated');

  // Check if user already voted
  const { data: existingVote } = await supabase
    .from('issue_votes')
    .select('*')
    .eq('issue_id', issueId)
    .eq('user_id', user.id)
    .single();

  if (existingVote) {
    if (existingVote.vote_type === voteType) {
      // Remove vote if same type
      const { error } = await supabase
        .from('issue_votes')
        .delete()
        .eq('id', existingVote.id);
      return { error };
    } else {
      // Update vote type
      const { error } = await supabase
        .from('issue_votes')
        .update({ vote_type: voteType })
        .eq('id', existingVote.id);
      return { error };
    }
  } else {
    // Create new vote
    const { error } = await supabase
      .from('issue_votes')
      .insert([{
        issue_id: issueId,
        user_id: user.id,
        vote_type: voteType,
      }]);
    return { error };
  }
};

export const getUserVote = async (issueId) => {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: null, error: null };

  const { data, error } = await supabase
    .from('issue_votes')
    .select('*')
    .eq('issue_id', issueId)
    .eq('user_id', user.id)
    .single();
  return { data, error };
};

// Feedback functions
export const createFeedback = async (feedbackData) => {
  const { data, error } = await supabase
    .from('feedback')
    .insert([feedbackData])
    .select()
    .single();
  return { data, error };
};

export const getUserFeedback = async () => {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: [], error: null };

  const { data, error } = await supabase
    .from('feedback')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });
  return { data, error };
};

// Municipal officials functions
export const getMunicipalOfficials = async () => {
  const { data, error } = await supabase
    .from('municipal_officials')
    .select('*')
    .eq('is_active', true)
    .order('display_order', { ascending: true })
    .order('name', { ascending: true });
  return { data, error };
};

// Notifications functions
export const getUserNotifications = async () => {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: [], error: null };

  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(50);
  return { data, error };
};

export const updateNotificationSettings = async (userId, settings) => {
  const { data, error } = await supabase
    .from('profiles')
    .update({ notification_settings: settings })
    .eq('id', userId);
  return { data, error };
};

// Leaderboard functions
export const getLeaderboard = async (period = 'month') => {
  const { data, error } = await supabase
    .from('profiles')
    .select(`
      id,
      full_name,
      first_name,
      user_type,
      points,
      avatar_url,
      created_at
    `)
    .not('user_type', 'eq', 'admin')
    .order('points', { ascending: false })
    .limit(100);

  // Calculate additional stats
  if (data) {
    const enhancedData = await Promise.all(
      data.map(async (user) => {
        // Get user's issues count
        const { data: issues } = await supabase
          .from('issues')
          .select('id')
          .eq('user_id', user.id);

        // Get user's posts count
        const { data: posts } = await supabase
          .from('community_posts')
          .select('id')
          .eq('user_id', user.id);

        return {
          ...user,
          total_score: user.points,
          issues_reported: issues?.length || 0,
          posts_created: posts?.length || 0,
          badges: [], // Can be enhanced later
          level: user.points > 1000 ? 'Expert' : user.points > 500 ? 'Advanced' : user.points > 100 ? 'Intermediate' : 'Beginner',
        };
      })
    );

    return { data: enhancedData, error };
  }

  return { data, error };
};

// Dashboard functions
export const getAdminDashboardStats = async () => {
  try {
    const [issuesResult, usersResult, tendersResult] = await Promise.all([
      supabase.from('issues').select('id, status, created_at, resolved_at'),
      supabase.from('profiles').select('id, user_type, created_at'),
      supabase.from('tenders').select('id, status, created_at')
    ]);

    const issues = issuesResult.data || [];
    const users = usersResult.data || [];
    const tenders = tendersResult.data || [];

    // Calculate resolution rate
    const resolvedIssues = issues.filter(i => i.status === 'resolved');
    const resolutionRate = issues.length > 0 ? Math.round((resolvedIssues.length / issues.length) * 100) : 0;

    // Calculate average response time
    let responseTime = '0 days';
    if (resolvedIssues.length > 0) {
      const totalDays = resolvedIssues.reduce((sum, issue) => {
        if (issue.resolved_at) {
          const created = new Date(issue.created_at);
          const resolved = new Date(issue.resolved_at);
          return sum + Math.ceil((resolved - created) / (1000 * 60 * 60 * 24));
        }
        return sum;
      }, 0);
      responseTime = `${Math.round(totalDays / resolvedIssues.length)} days`;
    }

    const stats = {
      total_issues: issues.length,
      pending_issues: issues.filter(i => i.status === 'pending').length,
      in_progress_issues: issues.filter(i => i.status === 'in_progress').length,
      resolved_issues: resolvedIssues.length,
      resolution_rate: resolutionRate,
      response_time: responseTime,
      active_users: users.filter(u => u.user_type !== 'admin').length,
      recent_issues: issues.filter(i => {
        const weekAgo = new Date();
        weekAgo.setDate(weekAgo.getDate() - 7);
        return new Date(i.created_at) > weekAgo;
      }).length,
      active_tenders: tenders.filter(t => t.status === 'available').length,
    };

    return { data: stats, error: null };
  } catch (error) {
    return { data: null, error };
  }
};

export const getAreaSuperAdminDashboard = async () => {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('User not authenticated');

    const { data: profile } = await getUserProfile(user.id);
    const areaId = profile.data?.assigned_area_id;

    if (!areaId) {
      return { data: { issues: [], departments: [], areaId: null }, error: null };
    }

    const [issuesResult, departmentsResult] = await Promise.all([
      getIssues({ areaId }),
      getDepartments()
    ]);

    return {
      data: {
        issues: issuesResult.data || [],
        departments: departmentsResult.data || [],
        areaId,
      },
      error: null
    };
  } catch (error) {
    return { data: null, error };
  }
};

export const getDepartmentAdminDashboard = async () => {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('User not authenticated');

    const { data: profile } = await getUserProfile(user.id);
    const departmentId = profile.data?.assigned_department_id;

    if (!departmentId) {
      return { data: { issues: [], tenders: [], contractors: [], departmentId: null }, error: null };
    }

    const [issuesResult, tendersResult, contractorsResult] = await Promise.all([
      getIssuesByWorkflowStage('department_assigned', null, departmentId),
      getTenders(),
      supabase.from('profiles').select('*').eq('user_type', 'tender')
    ]);

    return {
      data: {
        issues: issuesResult.data || [],
        tenders: tendersResult.data || [],
        contractors: contractorsResult.data || [],
        departmentId,
      },
      error: null
    };
  } catch (error) {
    return { data: null, error };
  }
};

// Upload functions
export const uploadAvatar = async (imageUri, userId) => {
  try {
    const fileExt = imageUri.split('.').pop();
    const fileName = `${userId}-${Date.now()}.${fileExt}`;
    const filePath = `avatars/${fileName}`;

    // Convert URI to blob for upload
    const response = await fetch(imageUri);
    const blob = await response.blob();

    const { data, error } = await supabase.storage
      .from('avatars')
      .upload(filePath, blob);

    if (error) throw error;

    // Get public URL
    const { data: { publicUrl } } = supabase.storage
      .from('avatars')
      .getPublicUrl(filePath);

    // Update user profile
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ avatar_url: publicUrl })
      .eq('id', userId);

    if (updateError) throw updateError;

    return { data: { url: publicUrl }, error: null };
  } catch (error) {
    return { data: null, error };
  }
};

// Real-time subscriptions
export const subscribeToIssueUpdates = (callback) => {
  return supabase
    .channel('issues')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'issues' }, callback)
    .subscribe();
};

export const subscribeToTenderUpdates = (callback) => {
  return supabase
    .channel('tenders')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tenders' }, callback)
    .subscribe();
};

export const subscribeToAssignmentUpdates = (callback) => {
  return supabase
    .channel('assignments')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'issue_assignments' }, callback)
    .subscribe();
};

// Verification functions
export const sendVerificationEmail = async (email) => {
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: email,
  });
  return { error };
};

export default supabase;