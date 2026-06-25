// src/features/notifications/NotificationCenter.tsx
//
// Notification Center component for ShiroScout.
// Renders a bell icon with unread badge in the navbar, and a slide-in drawer
// panel showing all notifications with severity indicators and actions.

import {
  Badge,
  Box,
  IconButton,
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  ListItemIcon,
  Typography,
  Divider,
  Button,
  Tooltip,
} from "@mui/material";
import {
  CheckCircle as CheckCircleIcon,
  Info as InfoIcon,
  Warning as WarningIcon,
  Error as ErrorIcon,
  Close as CloseIcon,
  MarkEmailRead as MarkReadIcon,
  DeleteSweep as ClearAllIcon,
  Notifications as BellIcon,
  NotificationsOff as EmptyIcon,
} from "@mui/icons-material";
import { useCallback, useState } from "react";
import { useNavigate } from "react-router";
import { useNotifications } from "./useNotifications";
import { ss } from "@/features/shell/theme";
import type { NotificationSeverity } from "./types";

// ─── Severity config ──────────────────────────────────────────

const SEVERITY_CONFIG: Record<NotificationSeverity, { color: string; icon: React.ReactNode; bg: string }> = {
  info: {
    color: "#58a6ff",
    icon: <InfoIcon sx={{ fontSize: 18, color: "#58a6ff" }} />,
    bg: "rgba(88, 166, 255, 0.1)",
  },
  success: {
    color: "#3fb950",
    icon: <CheckCircleIcon sx={{ fontSize: 18, color: "#3fb950" }} />,
    bg: "rgba(63, 185, 80, 0.1)",
  },
  warning: {
    color: "#d29922",
    icon: <WarningIcon sx={{ fontSize: 18, color: "#d29922" }} />,
    bg: "rgba(210, 153, 34, 0.1)",
  },
  error: {
    color: "#f85149",
    icon: <ErrorIcon sx={{ fontSize: 18, color: "#f85149" }} />,
    bg: "rgba(248, 81, 73, 0.1)",
  },
};

// ─── Component ────────────────────────────────────────────────

export function NotificationCenter() {
  const [open, setOpen] = useState(false);
  const {
    notifications,
    dismissNotification,
    markRead,
    markAllRead,
    clearAll,
    unreadCount,
  } = useNotifications();
  const navigate = useNavigate();

  const handleToggle = useCallback(() => setOpen((p) => !p), []);
  const handleClose = useCallback(() => setOpen(false), []);

  const handleNotificationClick = useCallback(
    (id: string, route?: string) => {
      markRead(id);
      if (route) {
        navigate(route);
        handleClose();
      }
    },
    [markRead, navigate, handleClose]
  );

  return (
    <>
      {/* Bell Icon Button with Badge */}
      <Tooltip title={unreadCount > 0 ? `${unreadCount} unread notifications` : "No new notifications"}>
        <IconButton
          onClick={handleToggle}
          size="small"
          sx={{
            color: open ? ss.accentBlue : ss.textSecondary,
            transition: "all .15s",
            "&:hover": { color: ss.textPrimary, background: ss.bgActive },
          }}
        >
          <Badge
            badgeContent={unreadCount}
            color="error"
            overlap="circular"
            sx={{
              "& .MuiBadge-badge": {
                fontSize: 9,
                minWidth: 16,
                height: 16,
                fontWeight: 700,
              },
            }}
          >
            <BellIcon sx={{ fontSize: 20 }} />
          </Badge>
        </IconButton>
      </Tooltip>

      {/* Drawer Panel */}
      <Drawer
        anchor="right"
        onClose={handleClose}
        open={open}
        PaperProps={{
          sx: {
            width: 380,
            maxWidth: "90vw",
            background: ss.bgBase,
            borderLeft: `1px solid ${ss.border}`,
            color: ss.textPrimary,
            fontFamily: ss.fontUI,
          },
        }}
      >
        {/* Header */}
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            px: 2,
            py: 1.5,
            borderBottom: `1px solid ${ss.border}`,
          }}
        >
          <Typography sx={{ fontSize: 14, fontWeight: 600, color: ss.textPrimary }}>
            Notifications
            {notifications.length > 0 && (
              <Typography
                component="span"
                sx={{ fontSize: 11, color: ss.textMuted, ml: 1, fontWeight: 400 }}
              >
                ({notifications.length})
              </Typography>
            )}
          </Typography>
          <Box sx={{ display: "flex", gap: 0.5 }}>
            {unreadCount > 0 && (
              <Tooltip title="Mark all as read">
                <IconButton
                  onClick={markAllRead}
                  size="small"
                  sx={{ color: ss.textMuted, "&:hover": { color: ss.textPrimary } }}
                >
                  <MarkReadIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </Tooltip>
            )}
            {notifications.length > 0 && (
              <Tooltip title="Clear all">
                <IconButton
                  onClick={clearAll}
                  size="small"
                  sx={{ color: ss.textMuted, "&:hover": { color: ss.textPrimary } }}
                >
                  <ClearAllIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </Tooltip>
            )}
            <Tooltip title="Close">
              <IconButton
                onClick={handleClose}
                size="small"
                sx={{ color: ss.textMuted, "&:hover": { color: ss.textPrimary } }}
              >
                <CloseIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </Tooltip>
          </Box>
        </Box>

        {/* Notification List */}
        {notifications.length === 0 ? (
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              py: 8,
              color: ss.textMuted,
              gap: 1,
            }}
          >
            <EmptyIcon sx={{ fontSize: 40, opacity: 0.4 }} />
            <Typography sx={{ fontSize: 13, opacity: 0.6 }}>
              No notifications yet
            </Typography>
          </Box>
        ) : (
          <List disablePadding sx={{ flex: 1, overflow: "auto" }}>
            {notifications.map((notif) => {
              const sev = SEVERITY_CONFIG[notif.severity] ?? SEVERITY_CONFIG.info;
              return (
                <Box key={notif.id}>
                  <ListItem
                    disablePadding
                    secondaryAction={
                      <IconButton
                        edge="end"
                        onClick={(e) => {
                          e.stopPropagation();
                          dismissNotification(notif.id);
                        }}
                        size="small"
                        sx={{ color: ss.textMuted, opacity: 0.5, "&:hover": { opacity: 1 } }}
                      >
                        <CloseIcon sx={{ fontSize: 14 }} />
                      </IconButton>
                    }
                  >
                    <ListItemButton
                      onClick={() => handleNotificationClick(notif.id, notif.route)}
                      sx={{
                        py: 1.25,
                        px: 2,
                        background: notif.read ? "transparent" : sev.bg,
                        "&:hover": { background: ss.bgActive },
                      }}
                    >
                      <ListItemIcon sx={{ minWidth: 32 }}>
                        {sev.icon}
                      </ListItemIcon>
                      <ListItemText
                        primary={
                          <Typography
                            sx={{
                              fontSize: 12.5,
                              fontWeight: notif.read ? 400 : 600,
                              color: ss.textPrimary,
                              lineHeight: 1.3,
                            }}
                          >
                            {notif.title}
                          </Typography>
                        }
                        secondary={
                          <Box>
                            {notif.message && (
                              <Typography
                                sx={{
                                  fontSize: 11,
                                  color: ss.textMuted,
                                  mt: 0.25,
                                  lineHeight: 1.3,
                                }}
                              >
                                {notif.message}
                              </Typography>
                            )}
                            <Typography
                              sx={{
                                fontSize: 10,
                                color: ss.textMuted,
                                mt: 0.5,
                                opacity: 0.6,
                                display: "flex",
                                gap: 1,
                              }}
                            >
                              <span>{notif.timestamp.slice(11, 19)}</span>
                              {notif.source && <span>· {notif.source}</span>}
                              {notif.actionLabel && notif.route && (
                                <Button
                                  size="small"
                                  sx={{
                                    ml: "auto",
                                    fontSize: 10,
                                    minWidth: 0,
                                    p: 0,
                                    color: ss.accentBlue,
                                    textTransform: "none",
                                    fontWeight: 600,
                                    "&:hover": { textDecoration: "underline", background: "none" },
                                  }}
                                >
                                  {notif.actionLabel}
                                </Button>
                              )}
                            </Typography>
                          </Box>
                        }
                      />
                    </ListItemButton>
                  </ListItem>
                  <Divider
                    component="li"
                    sx={{ borderColor: ss.border, opacity: 0.5 }}
                  />
                </Box>
              );
            })}
          </List>
        )}
      </Drawer>
    </>
  );
}