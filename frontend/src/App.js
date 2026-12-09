import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider, MODERATION_ROLES } from './auth/AuthContext';
import { CurrencyProvider } from './context/CurrencyContext';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import RoleRoute from './components/RoleRoute';
import { ToastProvider } from './components/Toast';
import HomePage from './features/home/HomePage';
import LoginPage from './features/auth/LoginPage';
import RegisterPage from './features/auth/RegisterPage';
import VerifyEmailPage from './features/auth/VerifyEmailPage';
import ForgotPasswordPage from './features/auth/ForgotPasswordPage';
import ResetPasswordPage from './features/auth/ResetPasswordPage';
import ProfilePage from './features/profile/ProfilePage';
import SettingsPage from './features/profile/SettingsPage';
import PublicProfilePage from './features/profile/PublicProfilePage';
import UnauthorizedPage from './features/misc/UnauthorizedPage';
import NotFoundPage from './features/misc/NotFoundPage';
import TierBrowsePage from './features/marketplace/TierBrowsePage';
import CreatorTierManagePage from './features/marketplace/CreatorTierManagePage';
import SubscriptionListPage from './features/marketplace/SubscriptionListPage';
import ItemBrowsePage from './features/marketplace/ItemBrowsePage';
import CreatorItemManagePage from './features/marketplace/CreatorItemManagePage';
import CreatorDashboardPage from './features/creator/CreatorDashboardPage';
import CheckoutPage from './features/marketplace/CheckoutPage';
import TipPage from './features/marketplace/TipPage';
import PurchaseHistoryPage from './features/marketplace/PurchaseHistoryPage';
import SkinPickerPage from './features/marketplace/SkinPickerPage';
import PostListPage from './features/feed/PostListPage';
import PostDetailPage from './features/feed/PostDetailPage';
import FeedPage from './features/feed/FeedPage';
import ForumCategoriesPage from './features/forum/ForumCategoriesPage';
import ForumThreadsPage from './features/forum/ForumThreadsPage';
import ForumThreadPage from './features/forum/ForumThreadPage';
import AdminAdsPage from './features/admin/AdminAdsPage';
import AdminUsersPage from './features/admin/AdminUsersPage';
import AdminDashboardPage from './features/admin/AdminDashboardPage';
import ModerationPage from './features/moderation/ModerationPage';
import ReportsPage from './features/reports/ReportsPage';
import ActiveAdsPage from './features/ads/ActiveAdsPage';
import ArtGalleryPage from './features/artworks/ArtGalleryPage';
import ArtworkDetailPage from './features/artworks/ArtworkDetailPage';
import LibraryPage from './features/content/LibraryPage';
import ContentDetailPage from './features/content/ContentDetailPage';
import ContentDashboard from './features/content/ContentDashboard';
import ReaderPage from './features/content/ReaderPage';
import MessagesPage from './features/messages/MessagesPage';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <CurrencyProvider>
          <AuthProvider>
            <Routes>
              <Route path="/read/:contentId" element={<ReaderPage />} />
              <Route path="/read/:contentId/:chapterNumber" element={<ReaderPage />} />
              <Route element={<Layout />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/verify-email" element={<VerifyEmailPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/u/:username" element={<PublicProfilePage />} />
                <Route path="/unauthorized" element={<UnauthorizedPage />} />
                <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
                <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />

                <Route path="/tiers" element={<TierBrowsePage />} />
                <Route path="/items" element={<ItemBrowsePage />} />
                <Route path="/posts" element={<PostListPage />} />
                <Route path="/posts/:id" element={<PostDetailPage />} />
                <Route path="/feed" element={<FeedPage />} />
                <Route path="/forum" element={<ForumCategoriesPage />} />
                <Route path="/forum/threads" element={<ForumThreadsPage />} />
                <Route path="/forum/threads/:id" element={<ForumThreadPage />} />
                <Route path="/ads/active" element={<ActiveAdsPage />} />
                <Route path="/artworks" element={<ArtGalleryPage />} />
                <Route path="/artworks/:id" element={<ArtworkDetailPage />} />
                <Route path="/library" element={<LibraryPage />} />
                <Route path="/contents/:contentId" element={<ContentDetailPage />} />
                <Route path="/messages" element={<ProtectedRoute><MessagesPage /></ProtectedRoute>} />

                <Route path="/checkout/:id" element={<RoleRoute requireVerified><CheckoutPage /></RoleRoute>} />
                <Route path="/tips" element={<RoleRoute requireVerified><TipPage /></RoleRoute>} />
                <Route path="/skins" element={<RoleRoute requireVerified><SkinPickerPage /></RoleRoute>} />
                <Route path="/subscriptions/me" element={<ProtectedRoute><SubscriptionListPage /></ProtectedRoute>} />
                <Route path="/purchases/me" element={<ProtectedRoute><PurchaseHistoryPage /></ProtectedRoute>} />
                <Route path="/creator/dashboard" element={<RoleRoute roles={['creator', 'admin']} requireVerified><CreatorDashboardPage /></RoleRoute>} />
                <Route path="/creator/content" element={<RoleRoute roles={['creator', 'admin']} requireVerified><ContentDashboard /></RoleRoute>} />
                <Route path="/creator/tiers" element={<RoleRoute roles={['creator']} requireVerified><CreatorTierManagePage /></RoleRoute>} />
                <Route path="/creator/items" element={<RoleRoute roles={['creator', 'admin']} requireVerified><CreatorItemManagePage /></RoleRoute>} />
                <Route path="/admin/dashboard" element={<RoleRoute roles={['admin']}><AdminDashboardPage /></RoleRoute>} />
                <Route path="/admin/ads" element={<RoleRoute roles={['admin']}><AdminAdsPage /></RoleRoute>} />
                <Route path="/admin/users" element={<RoleRoute roles={['admin']}><AdminUsersPage /></RoleRoute>} />
                <Route path="/reports" element={<ProtectedRoute><ReportsPage /></ProtectedRoute>} />
                <Route path="/moderation" element={<RoleRoute roles={MODERATION_ROLES} requireVerified><ModerationPage /></RoleRoute>} />

                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Routes>
          </AuthProvider>
        </CurrencyProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
