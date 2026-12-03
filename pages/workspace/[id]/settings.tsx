"use client"

import type { pageWithLayout } from "@/layoutTypes"
import { IconChevronRight, IconHome, IconLock, IconFlag, IconKey, IconServer, IconBellExclamation, IconHourglassHigh, IconCalendarEvent, IconBrandDiscord, IconTrash } from "@tabler/icons-react"
import Permissions from "@/components/settings/permissions"
import Workspace from "@/layouts/workspace"
import type { GetServerSideProps } from "next"
import * as All from "@/components/settings/general"
import * as Api from "@/components/settings/api"
import * as SessionComponents from "@/components/settings/sessions"
import * as Instance from "@/components/settings/instance"
import * as Services from "@/components/settings/services"
import toast, { Toaster } from "react-hot-toast"
import { getGroupRoles } from "@/utils/roblox"
import { withSessionSsr } from "@/lib/withSession"
import prisma from "@/utils/database"
import { useState, useEffect } from "react"
import clsx from "clsx"
import { useRouter } from "next/router"
import axios from "axios"

export const getServerSideProps: GetServerSideProps = withSessionSsr(async ({ params, res, req }) => {
  if (!params?.id) {
    res.statusCode = 404
    return { props: {} }
  }

  const workspaceGroupId = Number.parseInt(params.id as string);
  const currentUserId = req.session?.userid;

  if (!currentUserId) {
    return {
      redirect: {
        destination: "/login",
        permanent: false,
      },
    };
  }

  const currentUser = await prisma.user.findFirst({
    where: { userid: BigInt(currentUserId) },
    include: {
      workspaceMemberships: {
        where: { workspaceGroupId },
      },
      roles: {
        where: { workspaceGroupId },
      },
    },
  });

  const membership = currentUser?.workspaceMemberships?.[0];
  const isAdmin = membership?.isAdmin || false;
  const userPermissions = currentUser?.roles?.[0]?.permissions || [];

  const allowedPermissions = [
    "admin",
    "workspace_customisation",
    "reset_activity",
    "manage_features",
    "manage_apikeys",
    "view_audit_logs",
  ];
  const isAuthorized =
    isAdmin || userPermissions.some((perm: string) => allowedPermissions.includes(perm));

  if (!isAuthorized) {
    return {
      props: {
        roles: [],
        departments: [],
        grouproles: [],
        isAdmin: false,
        userPermissions: [],
        isUnauthorized: true,
      },
    };
  }

  const grouproles = await getGroupRoles(Number(params.id))

  const roles = await prisma.role.findMany({
    where: {
      workspaceGroupId: Number.parseInt(params.id as string),
    }
  })

  const departments = await prisma.department.findMany({
    where: {
      workspaceGroupId: Number.parseInt(params.id as string),
    }
  })

  return {
    props: {
      roles: JSON.parse(JSON.stringify(roles)),
      departments: JSON.parse(JSON.stringify(departments)),
      grouproles,
      isAdmin,
      userPermissions,
      isUnauthorized: false,
    },
  }
})

type Props = {
  roles: []
  departments: []
  grouproles: []
  isAdmin: boolean
  userPermissions: string[]
  isUnauthorized?: boolean
}

const SECTIONS = {
  general: {
    name: "General",
    icon: IconHome,
    description: "Basic workspace settings and preferences",
    components: Object.entries(All)
      .filter(([key]) => key === "Color" || key === "home" || key === "Admin")
      .sort(([keyA], [keyB]) => {
        if (keyA === "home") return -1;
        if (keyB === "home") return 1;
        if (keyA === "Admin") return 1;
        if (keyB === "Admin") return -1;
        return 0;
      })
      .map(([key, Component]) => ({
        key,
        component: Component,
        title: Component.title,
      })),
  },
  activity: {
    name: "Activity",
    icon: IconHourglassHigh,
    description: "Manage activity tracking and reset",
    components: Object.entries(All)
      .filter(([key]) => key === "Activity")
      .map(([key, Component]) => ({
        key,
        component: Component,
        title: Component.title,
      })),
  },
  sessions: {
    name: "Sessions",
    icon: IconCalendarEvent,
    description: "Manage session configuration",
    components: [
      SessionComponents.SessionRoles,
      SessionComponents.SessionTags,
      SessionComponents.SessionBoard,
      SessionComponents.SessionColors,
    ].map((Component) => ({
      key: Component.name,
      component: Component,
      title: Component.title,
    })),
  },
  features: {
    name: "Feature Flags",
    icon: IconFlag,
    description: "Enable or disable workspace features",
    components: Object.entries(All)
      .filter(([key]) => key === "Alliances" || key === "Recommendations" || key === "Policies" || key === "Moderation" || key === "Applications")
      .map(([key, Component]) => ({
        key,
        component: Component,
        title: Component.title,
      })),
  },
  permissions: {
    name: "Permissions",
    icon: IconLock,
    description: "Manage roles and user permissions",
    components: [],
  },
  audit: {
    name: "Audit Logs",
    icon: IconBellExclamation,
    description: "View workspace audit events and filters",
    components: [],
  },
  integrations: {
    name: "Discord",
    icon: IconBrandDiscord,
    description: "Configure Discord bot and Bloxlink integrations",
    components: Object.entries(Services).map(([key, Component]) => ({
      key,
      component: Component,
      title: Component.title,
    })),
  },
  instance: {
    name: "Services",
    icon: IconServer,
    description: "Configure external services and integrations",
    components: Object.entries(Instance).map(([key, Component]) => ({
      key,
      component: Component,
      title: Component.title,
    })),
  },
  api: {
    name: "Public API",
    icon: IconKey,
    description: "Manage API keys and access documentation",
    components: Object.entries(Api).map(([key, Component]) => ({
      key,
      component: Component,
      title: Component.title,
    })),
  },
}

const Settings: pageWithLayout<Props> = ({
  roles,
  departments,
  grouproles,
  isAdmin,
  userPermissions,
  isUnauthorized = false,
}) => {
  const router = useRouter()
  const [isSidebarExpanded] = useState(true)
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [isDeletingSessions, setIsDeletingSessions] = useState(false)
  const activeSection = (router.query.section as string) || "general"

  const hasPermission = (permission: string) => {
    return isAdmin || userPermissions.includes(permission);
  };

  const canAccessGeneral = hasPermission('workspace_customisation');
  const canAccessActivity = hasPermission('reset_activity');
  const canAccessSessions = hasPermission('manage_features');
  const canAccessFeatures = hasPermission('manage_features');
  const canAccessApi = hasPermission('manage_apikeys');
  const canAccessPermissions = isAdmin || hasPermission('admin');
  const canAccessAudit = hasPermission('view_audit_logs');
  const canAccessIntegrations = isAdmin || hasPermission('admin');
  const canAccessInstance = isAdmin || hasPermission('admin');

  const availableSections = Object.entries(SECTIONS).filter(([key]) => {
    if (key === 'general') return canAccessGeneral;
    if (key === 'activity') return canAccessActivity;
    if (key === 'sessions') return canAccessSessions;
    if (key === 'features') return canAccessFeatures;
    if (key === 'api') return canAccessApi;
    if (key === 'permissions') return canAccessPermissions;
    if (key === 'audit') return canAccessAudit;
    if (key === 'integrations') return canAccessIntegrations;
    if (key === 'instance') return canAccessInstance;
    return false;
  });

  const isLocked = isUnauthorized || availableSections.length === 0;

  useEffect(() => {
    if (!isLocked && availableSections.length > 0 && !availableSections.find(([key]) => key === activeSection)) {
      router.replace(`/workspace/${router.query.id}/settings?section=${availableSections[0][0]}`, undefined, { shallow: true });
    }
  }, [activeSection, availableSections, router, isLocked]);

  if (isLocked) {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-zinc-900">
        <div className="pagePadding">
          <div className="mb-6">
            <h1 className="text-2xl font-semibold text-zinc-900 dark:text-white">Settings</h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
              Manage your workspace preferences and configurations
            </p>
          </div>

          <div className="max-w-xl mx-auto mt-12 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl shadow-sm p-8 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-500/10 text-red-600 dark:text-red-400">
              <IconLock size={24} />
            </div>
            <h2 className="text-xl font-semibold text-zinc-900 dark:text-white">
              Access Restricted
            </h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
              You do not have permission to view or modify workspace settings. All configuration options are locked for your account.
            </p>
            <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
              Please contact your workspace administrator if you require access.
            </p>
            <div className="mt-6">
              <button
                type="button"
                onClick={() => router.push(`/workspace/${router.query.id}`)}
                className="px-5 py-2.5 rounded-lg bg-primary text-white text-sm font-medium hover:opacity-90 transition"
              >
                Back to Workspace
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const handleDeleteAllSessions = async () => {
    if (!router.query.id) return
    setIsDeletingSessions(true)
    try {
      const res = await axios.post(`/api/workspace/${router.query.id}/sessions/delete-all`)
      const deletedCount = res.data?.deletedCount ?? 0
      toast.success(`Deleted ${deletedCount} sessions permanently.`)
      setIsDeleteModalOpen(false)
    } catch (error: any) {
      console.error("Failed to delete all sessions:", error)
      toast.error(error?.response?.data?.error || "Failed to delete sessions.")
    } finally {
      setIsDeletingSessions(false)
    }
  }

  const renderContent = () => {
    if (activeSection === "permissions") {
      return (
        <div className="bg-white dark:bg-zinc-800 rounded-lg shadow-sm p-4 sm:p-6">
          <Permissions roles={roles} departments={departments} grouproles={grouproles} />
        </div>
      )
    }

    if (activeSection === "audit") {
      return (
        <div className="bg-white dark:bg-zinc-800 rounded-lg shadow-sm p-4 sm:p-6">
          <All.AuditLogs />
        </div>
      )
    }

    if (activeSection === "features") {
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {SECTIONS.features.components.map(({ component: Component, title, key }, index) => (
            <div key={index} className="bg-white dark:bg-zinc-800 rounded-lg shadow-sm p-3">
              <Component triggerToast={toast} isSidebarExpanded={isSidebarExpanded} />
            </div>
          ))}
        </div>
      )
    }

    if (activeSection === "api") {
      const apiComponents = [...SECTIONS.api.components]
      const apiKeyIndex = apiComponents.findIndex(({ key }) => key.toLowerCase().includes("key"))
      if (apiKeyIndex > 0) {
        const [apiKeyComponent] = apiComponents.splice(apiKeyIndex, 1)
        apiComponents.unshift(apiKeyComponent)
      }
      return apiComponents.map(({ component: Component }, index) => (
        <div key={index} className="bg-white dark:bg-zinc-800 rounded-lg shadow-sm p-4 sm:p-6 mb-4 last:mb-0">
          <div className="mb-4">
            <Component triggerToast={toast} />
          </div>
        </div>
      ))
    }

    const sectionItems = SECTIONS[activeSection as keyof typeof SECTIONS].components.map(({ component: Component, title, key }, index) => {
      const componentProps: any = { triggerToast: toast };

      if (key === 'Admin') {
        componentProps.isAdmin = isAdmin;
      } else {
        componentProps.isSidebarExpanded = isSidebarExpanded;
        componentProps.hasResetActivityOnly = activeSection === 'activity' && !isAdmin && !userPermissions.includes('workspace_customisation');
      }
      const renderTitle = activeSection !== 'sessions';

      return (
        <div key={index} className="bg-white dark:bg-zinc-800 rounded-lg shadow-sm p-4 sm:p-6 mb-4 last:mb-0">
          <div className="mb-4">
            {renderTitle && <h3 className="text-lg font-medium text-zinc-900 dark:text-white mb-2">{title}</h3>}
            <Component {...componentProps} />
          </div>
        </div>
      );
    })

    if (activeSection === "sessions") {
      return (
        <>
          {sectionItems}
          <div className="bg-white dark:bg-zinc-800 border border-red-500/30 rounded-lg shadow-sm p-4 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h3 className="text-lg font-medium text-zinc-900 dark:text-white">
                  Delete All Sessions
                </h3>
                <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                  Permanently remove all sessions across all days in this workspace.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(true)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-medium transition-colors shrink-0"
              >
                <IconTrash size={16} />
                <span>Delete All Sessions</span>
              </button>
            </div>
          </div>
        </>
      )
    }

    return sectionItems
  }

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-900">
      <div className="pagePadding">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold text-zinc-900 dark:text-white">Settings</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Manage your workspace preferences and configurations
          </p>
        </div>

        <div className="flex flex-col lg:flex-row gap-4">
          <div className="w-full md:hidden flex-shrink-0">
            <div className="bg-white dark:bg-zinc-800 rounded-lg shadow-sm p-3">
              <nav className="space-y-1">
                {availableSections.map(([key, section]) => {
                  const Icon = section.icon
                  return (
                    <button
                      key={key}
                      onClick={() => router.push(`/workspace/${router.query.id}/settings?section=${key}`)}
                      className={clsx(
                        "w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors",
                        activeSection === key
                          ? "text-primary bg-primary/10"
                          : "text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700",
                      )}
                    >
                      <Icon size={18} />
                      <span>{section.name}</span>
                      <IconChevronRight
                        size={16}
                        className={clsx(
                          "ml-auto transition-transform text-zinc-400 dark:text-zinc-300",
                          activeSection === key ? "rotate-90" : "",
                        )}
                      />
                    </button>
                  )
                })}
              </nav>
            </div>
          </div>

          <div className="flex-1 max-w-4xl">
            <div className="mb-4">
              <h2 className="text-lg font-medium text-zinc-900 dark:text-white">
                {SECTIONS[activeSection as keyof typeof SECTIONS]?.name || 'Settings'}
              </h2>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                {SECTIONS[activeSection as keyof typeof SECTIONS]?.description || 'Manage your settings'}
              </p>
            </div>

            <div className="space-y-4">{renderContent()}</div>
          </div>
        </div>
      </div>

      {isDeleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">
              Are you sure?
            </h3>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              This will permanently delete all sessions across all days. This action cannot be undone.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={isDeletingSessions}
                onClick={() => setIsDeleteModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-sm font-medium transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingSessions}
                onClick={handleDeleteAllSessions}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-medium transition-colors disabled:opacity-50"
              >
                {isDeletingSessions ? "Deleting..." : "Yes"}
              </button>
            </div>
          </div>
        </div>
      )}

      <Toaster position="bottom-center" />
    </div>
  )
}

Settings.layout = Workspace

export default Settings
