// Restrict ArgoCD's repository and destination before creating applications.
resource "kubectl_manifest" "appproject" {
  yaml_body  = yamlencode(local.argocd_projects["appproject"])
  depends_on = [helm_release.argocd]
}

resource "kubectl_manifest" "platform_project" {
  yaml_body  = yamlencode(local.argocd_projects["platform_project"])
  depends_on = [helm_release.argocd]
}

// ArgoCD watches the main BankApp Helm chart with values.yaml.
resource "kubectl_manifest" "argocd_cd_main" {
  yaml_body = yamlencode(local.argocd_applications["argocd_cd_main"])
  depends_on = [
    helm_release.argocd,
    kubectl_manifest.appproject,
    time_sleep.wait_for_argocd_cleanup
  ]
}

// ArgoCD reconciles platform storage manifests from Git.
resource "kubectl_manifest" "argocd_cd_storage" {
  yaml_body = yamlencode(local.argocd_applications["argocd_cd_storage"])
  depends_on = [
    helm_release.argocd,
    kubectl_manifest.platform_project,
    time_sleep.wait_for_argocd_cleanup
  ]
}

resource "time_sleep" "wait_for_argocd_cleanup" {
  depends_on = [
    helm_release.aws_load_balancer_controller,
    helm_release.external_secrets,
    helm_release.karpenter,
  ]
  destroy_duration = "90s"
}
