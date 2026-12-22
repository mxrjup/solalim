import {
  createRouter as _createRouter,
  createWebHistory,
  type RouteLocationNormalized,
  type RouteLocationRaw,
  type RouteRecordRaw,
} from 'vue-router'
import { setPageTitle } from './pageTitle'
import { parityEnabled } from '../config/features'
import { useAuthStore } from '@/modules/auth/store'
import { can } from '@/modules/auth/permissions'
import type { AuthMeDto } from '@/modules/auth/types/AuthMeDto'

// `title`: the page title (RGAA 8.6), the same words as its h1 (the home page: « Accueil », as in the menu).
// A parity page carries `meta: { parity: true }`: hidden until the parity release (P00).
export const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: () => import('../views/PageHome.vue'),
    meta: { title: 'Accueil' },
  },
  {
    path: '/privacy',
    component: () => import('../views/PagePrivacy.vue'),
    meta: { title: 'Politique de confidentialité' },
  },
  {
    path: '/mentions-legales',
    component: () => import('../views/PageLegal.vue'),
    meta: { title: 'Mentions légales' },
  },
  {
    path: '/eco-conception',
    component: () => import('../views/PageEcoDesign.vue'),
    meta: { title: "Déclaration d'écoconception" },
  },
  {
    path: '/aide',
    component: () => import('../views/PageHelp.vue'),
    meta: { title: 'Aide' },
  },
  {
    path: '/pages',
    component: () => import('../modules/page/views/PageContentList.vue'),
    meta: { title: "Pages d'information", parity: true },
  },
  {
    path: '/nouvelle-page',
    component: () => import('../modules/page/views/PageContentEdit.vue'),
    meta: { title: 'Créer une page', parity: true, permission: 'editPages' },
  },
  {
    path: '/pages/:slug/modifier',
    component: () => import('../modules/page/views/PageContentEdit.vue'),
    meta: { title: 'Modifier une page', parity: true, permission: 'editPages' },
  },
  {
    path: '/pages/:slug',
    component: () => import('../modules/page/views/PageContent.vue'),
    meta: { title: "Page d'information", parity: true },
  },
  {
    path: '/producteurs/:id(\\d+)',
    component: () => import('../modules/producer/views/PageProducer.vue'),
    meta: { title: "Fiche d'un producteur", parity: true },
  },
  {
    path: '/producteurs/:id(\\d+)/modifier',
    component: () => import('../modules/producer/views/PageProducerEdit.vue'),
    meta: { title: 'Modifier une fiche de producteur', parity: true, permission: 'session' },
  },
  {
    path: '/network',
    component: () => import('../modules/network/views/PageNetwork.vue'),
    meta: { title: 'Liste des réseaux' },
  },
  {
    path: '/carte',
    component: () => import('../modules/network/views/PageNetworkMap.vue'),
    meta: { title: 'Carte des réseaux' },
  },
  {
    path: '/network/:id',
    component: () => import('../modules/network/views/PageNetworkDetail.vue'),
    meta: { title: "Présentation d'un réseau" },
  },
  {
    path: '/network/:id/edit',
    component: () => import('../modules/network/views/PageNetworkUpdate.vue'),
    meta: { title: 'Modifier un réseau', permission: 'editNetwork' },
  },
  {
    path: '/network/:id/sous-groupes',
    component: () => import('../modules/network/views/PageSubgroups.vue'),
    meta: { title: 'Sous-groupes du réseau', parity: true, permission: 'editNetwork' },
  },
  {
    path: '/network/:id/membres',
    component: () => import('../modules/network/views/PageMembers.vue'),
    meta: { title: 'Membres du réseau', parity: true, permission: 'editNetwork' },
  },
  {
    path: '/network/:id/annuaire',
    component: () => import('../modules/network/views/PageDirectory.vue'),
    meta: { title: 'Annuaire du réseau', parity: true, permission: 'session' },
  },
  {
    path: '/network/:id(\\d+)/messages',
    component: () => import('../modules/message/views/PageMessages.vue'),
    meta: { title: 'Messages du réseau', parity: true, permission: 'session' },
  },
  {
    path: '/messages',
    component: () => import('../modules/message/views/PageMessages.vue'),
    meta: { title: 'Messages', parity: true, permission: 'session' },
  },
  {
    path: '/network/:id(\\d+)/archives',
    component: () => import('../modules/delivery/views/PageArchives.vue'),
    meta: { title: 'Archives des commandes', parity: true, permission: 'dashboard' },
  },
  {
    path: '/network/:id(\\d+)/achats',
    component: () => import('../modules/delivery/views/PageCrosstab.vue'),
    meta: { title: 'Achats par commande', parity: true, permission: 'dashboard' },
  },
  {
    path: '/network/create',
    component: () => import('../modules/network/views/PageNetworkCreate.vue'),
    meta: { title: 'Ajouter un réseau', permission: 'createNetwork' },
  },
  {
    path: '/candidatures',
    component: () => import('../modules/network/views/PageCandidacies.vue'),
    meta: { title: 'Candidatures en attente', parity: true, permission: 'answerCandidacies' },
  },
  {
    path: '/administration',
    component: () => import('../modules/delivery/views/PageDashboard.vue'),
    meta: { title: 'Administration', parity: true, permission: 'dashboard' },
  },
  {
    path: '/commandes/:id(\\d+)',
    component: () => import('../modules/delivery/views/PageDeliveryEdit.vue'),
    meta: { title: 'Gérer une commande', parity: true, permission: 'dashboard' },
  },
  {
    path: '/mes-commandes',
    component: () => import('../modules/delivery/views/PageMyOrders.vue'),
    meta: { title: 'Mes commandes', parity: true, permission: 'session' },
  },
  {
    path: '/commandes/:id(\\d+)/achats',
    component: () => import('../modules/delivery/views/PagePurchase.vue'),
    meta: { title: 'Commander', parity: true, permission: 'session' },
  },
  {
    path: '/commandes/:id(\\d+)/recapitulatif',
    component: () => import('../modules/delivery/views/PageSummary.vue'),
    meta: { title: 'Récapitulatif de la commande', parity: true, permission: 'session' },
  },
  {
    path: '/commandes/:id(\\d+)/e-mail',
    component: () => import('../modules/delivery/views/PageOrderMail.vue'),
    meta: { title: 'Écrire aux acheteurs', parity: true, permission: 'dashboard' },
  },
  {
    path: '/commandes/:id(\\d+)/achats-membres',
    component: () => import('../modules/delivery/views/PageMembersPurchases.vue'),
    meta: { title: 'Achats des membres', parity: true, permission: 'session' },
  },
  {
    path: '/commandes/:id(\\d+)/produits',
    component: () => import('../modules/delivery/views/PageProducts.vue'),
    meta: { title: 'Produits de la commande', parity: true, permission: 'dashboard' },
  },
  {
    path: '/commandes/:id(\\d+)/importer',
    component: () => import('../modules/delivery/views/PageProductImport.vue'),
    meta: { title: 'Importer des produits', parity: true, permission: 'dashboard' },
  },
  {
    path: '/comptes',
    component: () => import('../modules/user/views/PageUsers.vue'),
    meta: { title: 'Comptes', permission: 'manageUsers' },
  },
  {
    path: '/comptes/nouveau',
    component: () => import('../modules/user/views/PageUserForm.vue'),
    meta: { title: 'Créer un compte', permission: 'manageUsers' },
  },
  {
    path: '/comptes/:id(\\d+)',
    component: () => import('../modules/user/views/PageUserForm.vue'),
    meta: { title: 'Modifier un compte', permission: 'manageUsers' },
  },
  {
    path: '/mes-achats',
    component: () => import('../modules/delivery/views/PageHistory.vue'),
    meta: { title: 'Historique de mes achats', parity: true, permission: 'session' },
  },
  {
    path: '/classement',
    component: () => import('../modules/delivery/views/PageRanking.vue'),
    meta: { title: 'Classement des acheteurs', parity: true, permission: 'readRanking' },
  },
  {
    path: '/journal',
    component: () => import('../modules/journal/views/PageJournal.vue'),
    meta: { title: 'Journal des actions', parity: true, permission: 'readJournal' },
  },
  {
    path: '/connexion',
    component: () => import('../modules/auth/views/PageLogin.vue'),
    meta: { title: 'Connexion' },
  },
  {
    path: '/inscription',
    component: () => import('../modules/auth/views/PageRegister.vue'),
    meta: { title: 'Inscription', parity: true },
  },
  {
    path: '/mon-compte',
    component: () => import('../modules/auth/views/PageAccount.vue'),
    meta: { title: 'Mon compte', parity: true, permission: 'session' },
  },
  {
    path: '/mot-de-passe',
    component: () => import('../modules/auth/views/PagePassword.vue'),
    meta: { title: 'Changer mon mot de passe', permission: 'session' },
  },
  {
    path: '/mot-de-passe-oublie',
    component: () => import('../modules/auth/views/PagePasswordForgotten.vue'),
    meta: { title: 'Mot de passe oublié', parity: true },
  },
  {
    // The address written in the e-mail (ADR 0009).
    path: '/password/reset',
    component: () => import('../modules/auth/views/PagePasswordReset.vue'),
    meta: { title: 'Choisir un nouveau mot de passe', parity: true },
  },
  {
    path: '/interdit',
    component: () => import('../views/PageForbidden.vue'),
    meta: { title: 'Accès refusé' },
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/',
  },
]

/** Without the flag, parity pages are not registered: their URL falls back to the home page. */
export function visibleRoutes(all: RouteRecordRaw[], parity: boolean): RouteRecordRaw[] {
  return all
    .filter((route) => parity || !route.meta?.parity)
    .map((route) =>
      route.children ? { ...route, children: visibleRoutes(route.children, parity) } : route,
    )
}

/** Where to send a visitor who may not open `to`; undefined when the page opens. */
export function checkAccess(
  to: RouteLocationNormalized,
  user: AuthMeDto | null,
): RouteLocationRaw | undefined {
  // A temporary password must be changed before anything else (the link of an e-mail does it too).
  if (
    user?.mustChangePassword &&
    !['/mot-de-passe', '/connexion', '/password/reset'].includes(to.path)
  )
    return '/mot-de-passe'
  const permission = to.meta.permission
  if (!permission) return undefined
  // After the login, the login page sends back to the page asked for.
  if (!user) return { path: '/connexion', query: { redirect: to.fullPath } }
  if (!can(user, permission, Number(to.params.id))) return '/interdit'
  return undefined
}

export function createRouter() {
  const router = _createRouter({
    history: createWebHistory(),
    routes: visibleRoutes(routes, parityEnabled),
  })

  router.beforeEach(async (to) => {
    const auth = useAuthStore()
    if (!auth.isLoaded) await auth.fetchMe()
    return checkAccess(to, auth.user)
  })
  router.afterEach((to, _from, failure) => {
    if (!failure) setPageTitle(to.meta.title)
  })

  return router
}
