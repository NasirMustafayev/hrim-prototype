import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { 
  Check, ArrowRight, Users, Calendar, LineChart, Shield, 
  Sun, Moon, Clock, Briefcase, Database, Zap, 
  TrendingUp, Globe, Lock, BarChart3, FileText, Sparkles, Bell, LayoutDashboard, BookOpen
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useTheme } from "@/theme/ThemeProvider";
import { useAuth } from "@/auth/AuthProvider";
import { useEffect, useRef, useState, useMemo } from "react";
import { motion, useInView, useAnimation } from "framer-motion";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useDemoLogin } from "@/hooks/use-api-query";
import { toast } from "sonner";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

// Features will be created dynamically with translations

const AnimatedSection = ({ children, delay = 0, className = "" }: { children: React.ReactNode; delay?: number; className?: string }) => {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, margin: "-100px" });
  const controls = useAnimation();

  useEffect(() => {
    if (isInView) {
      controls.start("visible");
    }
  }, [isInView, controls]);

  return (
    <motion.div
      ref={ref}
      initial="hidden"
      animate={controls}
      variants={{
        hidden: { opacity: 0, y: 50 },
        visible: { 
          opacity: 1, 
          y: 0,
          transition: { duration: 0.6, delay }
        }
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

const FloatingIcon = ({ Icon, delay = 0 }: { Icon: any; delay?: number }) => {
  return (
    <motion.div
      animate={{
        y: [0, -10, 0],
      }}
      transition={{
        duration: 3,
        repeat: Infinity,
        delay,
        ease: "easeInOut",
      }}
    >
      <Icon className="h-6 w-6" />
    </motion.div>
  );
};

export default function Landing() {
  const { theme, toggleTheme } = useTheme();
  const { isAuthenticated, signIn } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [demoTurnstileToken, setDemoTurnstileToken] = useState("");
  const hasTurnstile = !!import.meta.env.VITE_TURNSTILE_SITE_KEY && import.meta.env.MODE === "production";

  const features = useMemo(() => [
    {
      icon: LayoutDashboard,
      title: t('landing.featureDashboard'),
      description: t('landing.featureDashboardDesc'),
      color: "text-blue-500",
      bgColor: "bg-blue-500/10",
      delay: 0.1,
    },
    {
      icon: BookOpen,
      title: t('landing.featureQuickstart'),
      description: t('landing.featureQuickstartDesc'),
      color: "text-amber-500",
      bgColor: "bg-amber-500/10",
      delay: 0.2,
    },
    {
      icon: Shield,
      title: t('landing.featureRoles'),
      description: t('landing.featureRolesDesc'),
      color: "text-cyan-500",
      bgColor: "bg-cyan-500/10",
      delay: 0.3,
    },
    {
      icon: Clock,
      title: t('landing.featureClock'),
      description: t('landing.featureClockDesc'),
      color: "text-green-500",
      bgColor: "bg-green-500/10",
      delay: 0.4,
    },
    {
      icon: Bell,
      title: t('landing.featureNotifications'),
      description: t('landing.featureNotificationsDesc'),
      color: "text-purple-500",
      bgColor: "bg-purple-500/10",
      delay: 0.5,
    },
    {
      icon: Briefcase,
      title: t('landing.featureCareers'),
      description: t('landing.featureCareersDesc'),
      color: "text-orange-500",
      bgColor: "bg-orange-500/10",
      delay: 0.6,
    },
  ], [t]);

  const benefits = useMemo(() => [
    t('landing.benefits.setUpMinutes'),
    t('landing.benefits.noTraining'),
    t('landing.benefits.affordable'),
    t('landing.benefits.worksAnyDevice'),
    t('landing.benefits.exportAnytime'),
    t('landing.benefits.simplePermissions'),
  ], [t]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      setMousePosition({ x: e.clientX, y: e.clientY });
    };
    window.addEventListener("mousemove", handleMouseMove);
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, []);

  const demoLogin = useDemoLogin({
    onSuccess: (data) => {
      signIn(data.token, data.user);
      toast.success(t('landing.demoCorpSuccess'));
      navigate("/dashboard");
    },
    onError: () => {
      toast.error(t('landing.demoCorpError'));
    },
  });

  const handleDemoClick = () => {
    setDemoTurnstileToken("");
    if (hasTurnstile) {
      setDemoModalOpen(true);
    } else {
      demoLogin.mutate();
    }
  };

  const handleDemoAccess = () => {
    if (hasTurnstile && !demoTurnstileToken) {
      toast.error(t("landing.completeSecurityCheck"));
      return;
    }
    demoLogin.mutate();
    setDemoModalOpen(false);
  };

  return (
    <div className="min-h-screen bg-background relative overflow-hidden">
      {/* Animated background gradient */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <motion.div
          className="absolute -top-40 -right-40 w-80 h-80 bg-primary/20 rounded-full blur-3xl"
          animate={{
            x: mousePosition.x * 0.02,
            y: mousePosition.y * 0.02,
          }}
          transition={{ type: "spring", stiffness: 50, damping: 20 }}
        />
        <motion.div
          className="absolute -bottom-40 -left-40 w-80 h-80 bg-blue-500/20 rounded-full blur-3xl"
          animate={{
            x: mousePosition.x * -0.02,
            y: mousePosition.y * -0.02,
          }}
          transition={{ type: "spring", stiffness: 50, damping: 20 }}
        />
      </div>

      <header className="container mx-auto px-6 py-6 flex items-center justify-between relative z-10">
        <motion.div 
          className="flex items-center gap-3"
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5 }}
        >
          <Link to="/" className="inline-flex" aria-label="Go to landing">
            <img 
              src="/hrimlogo1.svg" 
              alt="HRim" 
              className={`h-8 sm:h-10 app-logo ${theme === "dark" ? "app-logo-white" : "app-logo-oxford-blue"}`}
            />
          </Link>
          <span className="sr-only">HRim</span>
        </motion.div>
        <motion.div 
          className="flex items-center gap-3"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5 }}
        >
          <LanguageSwitcher />
          <Link to="/quickstart">
            <Button variant="ghost" size="sm">
              {t('quickstart.link')}
            </Button>
          </Link>
          <button
            aria-label="Toggle theme"
            onClick={toggleTheme}
            className="inline-flex items-center justify-center h-9 w-9 rounded-md border bg-card text-foreground hover:bg-muted transition"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          {isAuthenticated ? (
            <Link to="/dashboard">
              <Button size="sm" className="gap-2">
                {t('auth.goToDashboard')}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          ) : (
            <>
              <Link to="/login">
                <Button variant="outline" size="sm">{t('auth.signIn')}</Button>
              </Link>
              <Link to="/register">
                <Button size="sm" className="gap-2">
                  {t('auth.getStarted')}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </>
          )}
        </motion.div>
      </header>

      <main className="relative z-10">
        {/* Hero Section */}
        <AnimatedSection>
          <section className="container mx-auto px-6 pt-8 pb-10 sm:pt-20 sm:pb-24">
            <div className="max-w-4xl mx-auto text-center">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.2, type: "spring", stiffness: 200 }}
              >
                <Badge className="mb-6 text-sm px-4 py-1.5" variant="secondary">
                  <Sparkles className="h-3 w-3 mr-2 inline" />
                  {t('landing.perfectForSmallTeams')}
                </Badge>
              </motion.div>
              
              <motion.h1 
                className="text-4xl sm:text-6xl lg:text-7xl font-bold tracking-tight mb-6 bg-gradient-to-r from-primary to-blue-600 bg-clip-text text-transparent"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3, duration: 0.6 }}
              >
                {t('landing.heroTitle')}
              </motion.h1>
              
              <motion.p 
                className="mt-4 text-muted-foreground text-lg sm:text-xl max-w-2xl mx-auto leading-relaxed"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4, duration: 0.6 }}
              >
                {t('landing.heroSubtitle')}
              </motion.p>
              
              <motion.div 
                className="mt-8 flex flex-wrap justify-center gap-4"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5, duration: 0.6 }}
              >
                {isAuthenticated ? (
                  <Link to="/dashboard">
                    <Button size="lg" className="gap-2 text-base px-8">
                      {t('auth.goToDashboard')}
                      <ArrowRight className="h-5 w-5" />
                    </Button>
                  </Link>
                ) : (
                  <div className="flex flex-wrap justify-center gap-4">
                    <Button
                      size="lg"
                      variant="secondary"
                      className="gap-2 text-base px-8"
                      onClick={handleDemoClick}
                      disabled={demoLogin.isPending}
                    >
                      {demoLogin.isPending ? t('landing.demoCorpLoading') : t('landing.demoCorpCta')}
                      <ArrowRight className="h-5 w-5" />
                    </Button>
                    <Link to="/register">
                      <Button size="lg" className="gap-2 text-base px-8">
                        {t('landing.getStarted')}
                        <ArrowRight className="h-5 w-5" />
                      </Button>
                    </Link>
                  </div>
                )}
              </motion.div>

              {/* Floating Feature Icons */}
              <motion.div 
                className="mt-16 flex justify-center items-center gap-8 flex-wrap"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.7, duration: 0.6 }}
              >
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <FloatingIcon Icon={Briefcase} delay={0} />
                  <span>{t('landing.floatingIcons.careerPages')}</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <FloatingIcon Icon={Clock} delay={0.2} />
                  <span>{t('landing.floatingIcons.clockApp')}</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <FloatingIcon Icon={BarChart3} delay={0.4} />
                  <span>{t('landing.floatingIcons.analytics')}</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <FloatingIcon Icon={Database} delay={0.6} />
                  <span>{t('landing.floatingIcons.dataManagement')}</span>
                </div>
              </motion.div>
            </div>
          </section>
        </AnimatedSection>

        <Dialog open={demoModalOpen} onOpenChange={setDemoModalOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("landing.demoCorpCta")}</DialogTitle>
              <DialogDescription>{t("landing.demoCorpSecurityCheck")}</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                {t("landing.demoCorpSecurityDetails")}
              </p>
              {hasTurnstile && (
                <div className="flex justify-center">
                  <TurnstileWidget onVerify={setDemoTurnstileToken} action="demo_login" />
                </div>
              )}
            </div>
            <DialogFooter>
              <Button
                onClick={handleDemoAccess}
                disabled={demoLogin.isPending || (hasTurnstile && !demoTurnstileToken)}
                className="gap-2"
              >
                {demoLogin.isPending ? t("landing.demoCorpLoading") : t("landing.demoCorpCta")}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Dashboard Preview - Scroll Reveal */}
        <AnimatedSection delay={0.2}>
          <section className="container mx-auto px-6 mb-20">
            <div className="max-w-6xl mx-auto">
              <motion.div
                className="grid gap-8 lg:grid-cols-2 items-center"
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true, margin: "-100px" }}
                transition={{ duration: 0.8 }}
              >
                <motion.div
                  initial={{ opacity: 0, x: -50 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.8 }}
                >
                  <Badge className="mb-4" variant="secondary">{t('landing.dashboard.badge')}</Badge>
                  <h2 className="text-3xl sm:text-4xl font-bold mb-4">
                    {t('landing.dashboard.title')}
                  </h2>
                  <p className="text-muted-foreground text-lg mb-6">
                    {t('landing.dashboard.description')}
                  </p>
                  <ul className="space-y-3">
                    {[
                      t('landing.dashboard.dailyMonthlyCharts'),
                      t('landing.dashboard.employeeGrowth'),
                      t('landing.dashboard.recruitmentAnalytics'),
                      t('landing.dashboard.departmentInsights'),
                      t('landing.dashboard.exportReports')
                    ].map((item, index) => (
                      <motion.li 
                        key={item}
                        className="flex items-start gap-3"
                        initial={{ opacity: 0, x: -20 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.4, delay: 0.1 * index }}
                      >
                        <Check className="h-5 w-5 text-primary mt-0.5 flex-shrink-0" />
                        <span className="text-base">{item}</span>
                      </motion.li>
                    ))}
                  </ul>
                </motion.div>
                <motion.div
                  initial={{ opacity: 0, x: 50 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.8 }}
                  whileHover={{ scale: 1.02 }}
                >
                  <Card className="bg-gradient-card border-2 overflow-hidden shadow-2xl">
                    <CardContent className="p-0">
                      <div className="aspect-[16/10] w-full bg-muted/40 relative">
                        <img 
                          src="/dashboard_preview.jpg" 
                          alt="Dashboard - Overview of your team's data" 
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = '/preview.png';
                          }}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-background/40 via-transparent to-transparent" />
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              </motion.div>
            </div>
          </section>
        </AnimatedSection>

        {/* Clock App Preview - Scroll Reveal */}
        <AnimatedSection delay={0.3}>
          <section className="container mx-auto px-6 mb-20">
            <div className="max-w-6xl mx-auto">
              <motion.div
                className="grid gap-8 lg:grid-cols-2 items-center"
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true, margin: "-100px" }}
                transition={{ duration: 0.8 }}
              >
                <motion.div
                  initial={{ opacity: 0, x: -50 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.8 }}
                  whileHover={{ scale: 1.02 }}
                >
                  <Card className="bg-gradient-card border-2 overflow-hidden shadow-2xl">
                    <CardContent className="p-0">
                      <div className="aspect-[9/16] w-full bg-muted/40 relative max-w-[200px] mx-auto">
                        <img 
                          src="/clock_preview.png" 
                          alt="Clock App - Simple attendance tracking" 
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = '/clock_preview.png';
                          }}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-background/40 via-transparent to-transparent" />
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
                <motion.div
                  initial={{ opacity: 0, x: 50 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.8 }}
                >
                  <Badge className="mb-4" variant="secondary">{t('landing.clockApp.badge')}</Badge>
                  <h2 className="text-3xl sm:text-4xl font-bold mb-4">
                    {t('landing.clockApp.title')}
                  </h2>
                  <p className="text-muted-foreground text-lg mb-6">
                    {t('landing.clockApp.description')}
                  </p>
                  <ul className="space-y-3">
                    {[
                      t('landing.clockApp.oneTap'),
                      t('landing.clockApp.anyDevice'),
                      t('landing.clockApp.noPasswords'),
                      t('landing.clockApp.pwaInstall'),
                      t('landing.clockApp.realTime')
                    ].map((item, index) => (
                      <motion.li 
                        key={item}
                        className="flex items-start gap-3"
                        initial={{ opacity: 0, x: 20 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.4, delay: 0.1 * index }}
                      >
                        <Check className="h-5 w-5 text-primary mt-0.5 flex-shrink-0" />
                        <span className="text-base">{item}</span>
                      </motion.li>
                    ))}
                  </ul>
                </motion.div>
              </motion.div>
            </div>
          </section>
        </AnimatedSection>

        {/* Career Page Preview - Scroll Reveal */}
        <AnimatedSection delay={0.4}>
          <section className="container mx-auto px-6 mb-20">
            <div className="max-w-6xl mx-auto">
              <motion.div
                className="grid gap-8 lg:grid-cols-2 items-center"
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true, margin: "-100px" }}
                transition={{ duration: 0.8 }}
              >
                <motion.div
                  initial={{ opacity: 0, x: -50 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.8 }}
                >
                  <Badge className="mb-4" variant="secondary">{t('landing.careerPage.badge')}</Badge>
                  <h2 className="text-3xl sm:text-4xl font-bold mb-4">
                    {t('landing.careerPage.title')}
                  </h2>
                  <p className="text-muted-foreground text-lg mb-6">
                    {t('landing.careerPage.description')}
                  </p>
                  <ul className="space-y-3">
                    {[
                      t('landing.careerPage.createMinutes'),
                      t('landing.careerPage.beautifulPages'),
                      t('landing.careerPage.manageApplications'),
                      t('landing.careerPage.trackCandidates'),
                      t('landing.careerPage.resumeReview')
                    ].map((item, index) => (
                      <motion.li 
                        key={item}
                        className="flex items-start gap-3"
                        initial={{ opacity: 0, x: -20 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.4, delay: 0.1 * index }}
                      >
                        <Check className="h-5 w-5 text-primary mt-0.5 flex-shrink-0" />
                        <span className="text-base">{item}</span>
                      </motion.li>
                    ))}
                  </ul>
                </motion.div>
                <motion.div
                  initial={{ opacity: 0, x: 50 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.8 }}
                  whileHover={{ scale: 1.02 }}
                >
                  <Card className="bg-gradient-card border-2 overflow-hidden shadow-2xl">
                    <CardContent className="p-0">
                      <div className="aspect-[16/10] w-full bg-muted/40 relative">
                        <img 
                          src="/career_preview.jpg" 
                          alt="Career Page - Post jobs and manage applications" 
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = '/clock_preview.png';
                          }}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-background/40 via-transparent to-transparent" />
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              </motion.div>
            </div>
          </section>
        </AnimatedSection>

        {/* Key Features */}
        <AnimatedSection delay={0.3}>
          <section className="container mx-auto px-6 py-12 sm:py-20">
            <div className="text-center mb-12">
              <motion.h2 
                className="text-3xl sm:text-4xl font-bold mb-4"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6 }}
              >
                {t('landing.keyFeatures.title')}
              </motion.h2>
              <motion.p 
                className="text-muted-foreground text-lg max-w-2xl mx-auto"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: 0.1 }}
              >
                {t('landing.keyFeatures.subtitle')}
              </motion.p>
            </div>

            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {features.map(({ icon: Icon, title, description, color, bgColor, delay }, index) => (
                <motion.div
                  key={title}
                  initial={{ opacity: 0, y: 50 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.6, delay: delay }}
                  whileHover={{ y: -8, transition: { duration: 0.2 } }}
                >
                  <Card className="h-full hover:shadow-lg transition-shadow duration-300">
                    <CardContent className="pt-6">
                      <div className="flex flex-col gap-4">
                        <div className={`rounded-lg ${bgColor} w-fit p-3`}>
                          <Icon className={`h-6 w-6 ${color}`} />
                        </div>
                        <div>
                          <h3 className="font-semibold text-lg mb-2">{title}</h3>
                          <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              ))}
            </div>
          </section>
        </AnimatedSection>

        {/* Benefits Section */}
        <AnimatedSection delay={0.4}>
          <section className="container mx-auto px-6 py-12 sm:py-20 bg-muted/30 rounded-3xl my-16">
            <div className="max-w-4xl mx-auto">
              <div className="grid gap-8 lg:grid-cols-2 items-center">
                <motion.div
                  initial={{ opacity: 0, x: -50 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.6 }}
                >
                  <Badge className="mb-4" variant="secondary">{t('landing.benefits.title')}</Badge>
                  <h2 className="text-3xl sm:text-4xl font-bold mb-4">
                    {t('landing.benefits.heading')}
                  </h2>
                  <p className="text-muted-foreground text-lg mb-6">
                    {t('landing.benefits.subheading')}
                  </p>
                  <ul className="space-y-3">
                    {benefits.map((benefit, index) => (
                      <motion.li 
                        key={benefit}
                        className="flex items-start gap-3"
                        initial={{ opacity: 0, x: -20 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.4, delay: 0.1 * index }}
                      >
                        <Check className="h-5 w-5 text-primary mt-0.5 flex-shrink-0" />
                        <span className="text-base">{benefit}</span>
                      </motion.li>
                    ))}
                  </ul>
                </motion.div>

                <motion.div
                  className="grid grid-cols-2 gap-4"
                  initial={{ opacity: 0, x: 50 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.6 }}
                >
                  <Card className="p-6 text-center">
                    <div className="text-3xl font-bold text-primary mb-2">5 min</div>
                    <div className="text-sm text-muted-foreground">Setup Time</div>
                  </Card>
                  <Card className="p-6 text-center">
                    <div className="text-3xl font-bold text-primary mb-2">0</div>
                    <div className="text-sm text-muted-foreground">Training Needed</div>
                  </Card>
                  <Card className="p-6 text-center">
                    <div className="text-3xl font-bold text-primary mb-2">$</div>
                    <div className="text-sm text-muted-foreground">Affordable</div>
                  </Card>
                  <Card className="p-6 text-center">
                    <div className="text-3xl font-bold text-primary mb-2">100%</div>
                    <div className="text-sm text-muted-foreground">Simple</div>
                  </Card>
                </motion.div>
              </div>
            </div>
          </section>
        </AnimatedSection>

        {/* CTA Section */}
        <AnimatedSection delay={0.5}>
          <section className="container mx-auto px-6 py-16 sm:py-24">
            <motion.div 
              className="max-w-3xl mx-auto text-center"
              initial={{ opacity: 0, scale: 0.95 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
            >
              <h2 className="text-3xl sm:text-4xl font-bold mb-4">
                {t('landing.cta.title')}
              </h2>
              <p className="text-muted-foreground text-lg mb-8">
                {t('landing.cta.description')}
              </p>
              {!isAuthenticated && (
                <div className="flex flex-wrap justify-center gap-4">
                  <Link to="/register">
                    <Button size="lg" className="gap-2 text-base px-8">
                      {t('landing.cta.button')}
                      <ArrowRight className="h-5 w-5" />
                    </Button>
                  </Link>
                  <Link to="/login">
                    <Button size="lg" variant="outline" className="text-base px-8">
                      {t('auth.signIn')}
                    </Button>
                  </Link>
                </div>
              )}
            </motion.div>
          </section>
        </AnimatedSection>
      </main>

      <motion.footer 
        className="border-t py-8 text-center text-sm text-muted-foreground relative z-10"
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
      >
        <div className="container mx-auto px-6">
          <p>© {new Date().getFullYear()} HRim. All rights reserved.</p>
        </div>
      </motion.footer>
    </div>
  );
}
